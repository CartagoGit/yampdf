//! Compose / imposition — row-major shelf layout: 
//! left-to-right, top-to-bottom, new sheet when row/sheet full. NO implicit
//! scaling: a page larger than the usable area → OVERFLOW. Each source page
//! becomes a Form XObject placed with a translation matrix (vectors/text
//! preserved, never rasterized). Fit tolerance 0.3mm absorbs pt↔mm rounding
//! between declared sheets and engine MediaBoxes — not a scaling allowance.

use lopdf::{Dictionary, Document, Object, ObjectId, Stream};

use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT, IO_ERROR, OVERFLOW, PDF_INVALID};
use crate::contract::job_contract::{format_to_mm, length_to_mm};
use crate::pdf::compose_import_service::{assert_resolvable, empty_resources, ComposeImporter};

const PT_PER_MM: f64 = 72.0 / 25.4;
const TOL_PT: f64 = 0.3 * 72.0 / 25.4;

/// Upper bound for the DECODED content of one page (bytes).
///
/// Compose reads untrusted PDFs. A content stream that declares `/Filter`
/// must be decoded before it is copied into the Form XObject, and the decode
/// is bounded so a compression bomb cannot exhaust memory.
const MAX_PAGE_CONTENT_BYTES: usize = 64 * 1024 * 1024;

pub struct ComposeOptions {
    /// Sheet size in points [w, h].
    pub sheet_pt: [f64; 2],
    pub margin_pt: f64,
    pub gap_pt: f64,
}

pub struct Placement {
    pub input: usize,
    pub page: usize,
    pub sheet: usize,
    pub x_pt: f64,
    pub y_pt: f64,
}

pub struct ComposeResult {
    pub pdf: Vec<u8>,
    pub sheets: usize,
    pub placements: Vec<Placement>,
}

/// Resolve a contract sheet spec (named format or ["210mm","297mm"]) to pt.
pub fn sheet_to_pt(sheet: &serde_json::Value) -> Result<[f64; 2], YamPdfError> {
    if let Some(arr) = sheet.as_array() {
        if arr.len() == 2 {
            let w = length_to_mm(arr[0].as_str().unwrap_or(""))? * PT_PER_MM;
            let h = length_to_mm(arr[1].as_str().unwrap_or(""))? * PT_PER_MM;
            return Ok([w, h]);
        }
    }
    if let Some([w, h]) = format_to_mm(sheet) {
        return Ok([w * PT_PER_MM, h * PT_PER_MM]);
    }
    Err(YamPdfError::new(INVALID_INPUT, "compose", "compose sheet needs two dimensions (named format or [w,h])"))
}

fn num(o: &Object) -> Option<f64> {
    match o { Object::Integer(i) => Some(*i as f64), Object::Real(r) => Some(*r as f64), _ => None }
}

/// Effective MediaBox [x0,y0,x1,y1] of a page, inheriting from ancestors.
fn page_box(doc: &Document, page_id: ObjectId) -> [f64; 4] {
    let mut cur = Some(page_id);
    while let Some(id) = cur {
        let Ok(dict) = doc.get_object(id).and_then(|o| o.as_dict()) else { break };
        if let Ok(arr) = dict.get(b"MediaBox").and_then(|m| m.as_array()) {
            if arr.len() == 4 {
                if let (Some(a), Some(b), Some(c), Some(d)) = (num(&arr[0]), num(&arr[1]), num(&arr[2]), num(&arr[3])) {
                    return [a, b, c, d];
                }
            }
        }
        cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    [0.0, 0.0, 0.0, 0.0]
}

/// The box a page occupies AFTER its rotation is applied.
///
/// A page rotated 90 or 270 degrees is displayed with its sides swapped, so
/// its box is [x0, y1, x1, y0] in the page's own space; 180 degrees keeps
/// the box and turns the content inside it.
fn rotated_bbox(bbox: [f64; 4], rotate: i32) -> [f64; 4] {
    match rotate {
        90 | 270 => [bbox[0], bbox[3], bbox[2], bbox[1]],
        _ => bbox,
    }
}

/// The VISIBLE box of a page: its /CropBox when it declares one, its
/// /MediaBox otherwise.
///
/// The CropBox is the area the reader shows and the area the printer prints;
/// a page whose CropBox differs from its MediaBox must be imposed by the
/// CropBox, or the sheet shows parts of the page that are not meant to be
/// seen and misses the parts that are.
fn page_visible_box(doc: &Document, page_id: ObjectId) -> [f64; 4] {
    let mut cur = Some(page_id);
    while let Some(id) = cur {
        let Ok(dict) = doc.get_object(id).and_then(|o| o.as_dict()) else { break };
        if let Ok(arr) = dict.get(b"CropBox").and_then(|m| m.as_array()) {
            if arr.len() == 4 {
                if let (Some(a), Some(b), Some(c), Some(d)) = (num(&arr[0]), num(&arr[1]), num(&arr[2]), num(&arr[3])) {
                    return [a, b, c, d];
                }
            }
        }
        cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    page_box(doc, page_id)
}

/// The /Rotate of a page, in degrees (0 when the page declares none).
///
/// A page that declares a rotation is displayed rotated: imposing it
/// unrotated puts the content sideways on the sheet.
fn page_rotate(doc: &Document, page_id: ObjectId) -> i32 {
    let mut cur = Some(page_id);
    while let Some(id) = cur {
        let Ok(dict) = doc.get_object(id).and_then(|o| o.as_dict()) else { break };
        if let Ok(r) = dict.get(b"Rotate").and_then(|v| v.as_i64()) {
            // The specification allows any multiple of 90 degrees.
            let r = ((r % 360) + 360) % 360;
            return r as i32;
        }
        cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    0
}

/// The /UserUnit of a page (1 when the page declares none).
///
/// The user unit is the number of PDF units per unit of user space: a page
/// with /UserUnit 2 is twice as large as the same box without it.
fn page_user_unit(doc: &Document, page_id: ObjectId) -> f64 {
    let mut cur = Some(page_id);
    while let Some(id) = cur {
        let Ok(dict) = doc.get_object(id).and_then(|o| o.as_dict()) else { break };
        if let Some(u) = dict.get(b"UserUnit").ok().and_then(num) {
            if u > 0.0 && u.is_finite() {
                return u;
            }
        }
        cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    1.0
}

/// The effective /Resources of a page: its own, or the one it INHERITS
/// from an ancestor of the page tree.
///
/// A valid PDF may declare the resources once, on the page tree, and every
/// page below inherits them. Reading only the page's own dictionary would
/// drop them: the imposed page would lose its fonts and images. Merge
/// already resolves this inheritance; compose must too.
///
/// The id of the object that DECLARES the resources comes with them: the
/// pages that inherit the same declaration must share ONE imported copy.
fn page_resources(doc: &Document, page_id: ObjectId) -> Option<(ObjectId, Object)> {
    let mut cur = Some(page_id);
    while let Some(id) = cur {
        let Ok(dict) = doc.get_object(id).and_then(|o| o.as_dict()) else { break };
        if let Ok(res) = dict.get(b"Resources") {
            if !matches!(res, Object::Null) {
                return Some((id, res.clone()));
            }
        }
        cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    None
}

/// Decode one source content stream into plain operators and append it.
///
/// The bytes of a stream that declares `/Filter` are NOT operators: they are
/// the compressed form. Copying them into the Form XObject — whose dictionary
/// declares no filter — yields a page that renders as garbage. The content is
/// therefore decoded first. A stream that cannot be decoded is an ERROR, never
/// a silently empty page.
fn append_decoded_content(op: &str, buf: &mut Vec<u8>, stream: &Stream) -> Result<(), YamPdfError> {
    let decoded = stream
        .decompressed_content_with_limit(MAX_PAGE_CONTENT_BYTES)
        .map_err(|e| {
            YamPdfError::new(
                PDF_INVALID,
                op,
                format!("compose: content stream cannot be decoded: {e}"),
            )
        })?;
    if buf.len() + decoded.len() > MAX_PAGE_CONTENT_BYTES {
        return Err(YamPdfError::new(
            PDF_INVALID,
            op,
            "compose: decoded page content exceeds the size limit",
        ));
    }
    buf.extend_from_slice(&decoded);
    Ok(())
}

/// Compose source PDFs onto physical sheets. Pure in-process (lopdf).
pub fn compose(inputs: &[Vec<u8>], opts: &ComposeOptions, op: &str) -> Result<ComposeResult, YamPdfError> {
    if inputs.is_empty() {
        return Err(YamPdfError::new(INVALID_INPUT, op, "compose requires at least one input"));
    }
    let [sheet_w, sheet_h] = opts.sheet_pt;
    let (margin, gap) = (opts.margin_pt, opts.gap_pt);
    if sheet_w <= 0.0 || sheet_h <= 0.0 || margin < 0.0 || gap < 0.0 {
        return Err(YamPdfError::new(INVALID_INPUT, op, "sheet dimensions must be positive; margin/gap non-negative"));
    }
    let usable_w = sheet_w - 2.0 * margin;
    let usable_h = sheet_h - 2.0 * margin;
    if usable_w <= 0.0 || usable_h <= 0.0 {
        return Err(YamPdfError::new(INVALID_INPUT, op, "margin leaves no usable sheet area"));
    }

    let mut out = Document::with_version("1.5");
    let mut sheets: Vec<ObjectId> = Vec::new();
    let mut sheet_contents: Vec<Vec<u8>> = Vec::new();
    let mut sheet_resources: Vec<Vec<(String, ObjectId)>> = Vec::new();
    let mut placements: Vec<Placement> = Vec::new();

    let mut x = margin;
    let mut y_top = sheet_h - margin;
    let mut row_h = 0.0f64;

    for (input_idx, bytes) in inputs.iter().enumerate() {
        if bytes.len() < 5 || &bytes[..5] != b"%PDF-" {
            return Err(YamPdfError::new(PDF_INVALID, op, format!("input {input_idx} is not a PDF")));
        }
        let src = Document::load_mem(bytes)
            .map_err(|e| YamPdfError::new(PDF_INVALID, op, format!("input {input_idx} damaged: {e}").chars().take(200).collect::<String>()))?;
        // ONE map for this source document: every object it contributes is
        // copied into the output once, and the pages below reuse it.
        let mut importer = ComposeImporter::new(&src);
        for (page_num, page_id) in src.get_pages() {
            // The VISIBLE box (CropBox when declared, MediaBox otherwise),
            // scaled by the page's /UserUnit: a page in other units is
            // physically bigger than its box says.
            let unit = page_user_unit(&src, page_id);
            let raw = page_visible_box(&src, page_id);
            let bbox = [
                raw[0] * unit,
                raw[1] * unit,
                raw[2] * unit,
                raw[3] * unit,
            ];
            // A page that declares a rotation is displayed rotated: a 90 or
            // 270 degree page is imposed with its sides swapped.
            let rotate = page_rotate(&src, page_id);
            let (w, h) = match rotate {
                90 | 270 => (bbox[3] - bbox[1], bbox[2] - bbox[0]),
                _ => (bbox[2] - bbox[0], bbox[3] - bbox[1]),
            };
            if w > usable_w + TOL_PT || h > usable_h + TOL_PT {
                return Err(YamPdfError::new(OVERFLOW, op, format!(
                    "OVERFLOW: page {page_num} of input {input_idx} is {w:.2}x{h:.2}pt, usable sheet area is {usable_w:.2}x{usable_h:.2}pt; no implicit scaling")));
            }
            // new row when this page does not fit horizontally
            if x > margin && x + w > sheet_w - margin + TOL_PT {
                y_top -= row_h + gap;
                x = margin;
                row_h = 0.0;
            }
            // new sheet when it does not fit vertically
            if sheets.is_empty() || y_top - h < margin - TOL_PT {
                let sid = out.new_object_id();
                sheets.push(sid);
                sheet_contents.push(Vec::new());
                sheet_resources.push(Vec::new());
                x = margin;
                y_top = sheet_h - margin;
                row_h = 0.0;
            }
            let y_bottom = y_top - h;
            let si = sheets.len() - 1;

            // The page becomes a Form XObject: its /Contents are DECODED and
            // its effective /Resources are IMPORTED into the output.
            //
            // The source objects are copied ONCE per source document, into
            // the importer's map: a font shared by ten pages is copied once,
            // and the output grows with the objects the pages use, not with
            // the number of pages.
            let (content_bytes, res_obj) = {
                let pd = src.get_object(page_id).and_then(|o| o.as_dict())
                    .map_err(|_| YamPdfError::new(PDF_INVALID, op, "compose: source page is not a dictionary"))?;
                let mut buf: Vec<u8> = Vec::new();
                match pd.get(b"Contents") {
                    Ok(Object::Reference(rid)) => {
                        let s = src.get_object(*rid).and_then(|o| o.as_stream())
                            .map_err(|_| YamPdfError::new(PDF_INVALID, op, "compose: page /Contents is not a stream"))?;
                        append_decoded_content(op, &mut buf, s)?;
                    }
                    Ok(Object::Array(arr)) => {
                        // EVERY member of a /Contents array must be a content
                        // stream. A member that is not one (null, a number, a
                        // dictionary) is a malformed page: skipping it would
                        // compose a PARTIAL or blank page and the caller
                        // would never learn the source was broken.
                        for c in arr {
                            match c {
                                Object::Reference(rid) => {
                                    let s = src.get_object(*rid).and_then(|o| o.as_stream())
                                        .map_err(|_| YamPdfError::new(PDF_INVALID, op, "compose: page /Contents entry is not a stream"))?;
                                    append_decoded_content(op, &mut buf, s)?;
                                    buf.push(b'\n');
                                }
                                Object::Stream(s) => {
                                    append_decoded_content(op, &mut buf, s)?;
                                    buf.push(b'\n');
                                }
                                _ => {
                                    return Err(YamPdfError::new(
                                        PDF_INVALID,
                                        op,
                                        "compose: page /Contents array holds a member that is not a content stream",
                                    ));
                                }
                            }
                        }
                    }
                    Ok(Object::Stream(s)) => {
                        append_decoded_content(op, &mut buf, s)?;
                    }
                    Ok(_) => {
                        return Err(YamPdfError::new(PDF_INVALID, op, "compose: unsupported page /Contents"));
                    }
                    // No /Contents at all: a blank page is legitimate.
                    Err(_) => {}
                }
                // The EFFECTIVE resources: the page's own, or the ones it
                // inherits from the page tree. Resolved in the SOURCE
                // document and IMPORTED into the output, so the fonts and
                // images they name exist in the composed document and their
                // references point at the output's objects.
                let res = match page_resources(&src, page_id) {
                    Some((owner, r)) => importer.import_resources(&mut out, owner, &r, op)?,
                    None => empty_resources(),
                };
                (buf, res)
            };
            let xobj_id = out.new_object_id();
            let mut xdict = Dictionary::from_iter(vec![
                ("Type", Object::Name(b"XObject".to_vec())),
                ("Subtype", Object::Name(b"Form".to_vec())),
                ("FormType", Object::Integer(1)),
                // The BBox of a rotated page is the ROTATED box: the space
                // the page visually occupies on the sheet.
                ("BBox", Object::Array(rotated_bbox(bbox, rotate).iter().map(|v| Object::Real(*v as f32)).collect())),
                ("Resources", res_obj),
            ]);
            xdict.set("Length", Object::Integer(content_bytes.len() as i64));
            out.objects.insert(xobj_id, Object::Stream(Stream::new(xdict, content_bytes)));

            let name = format!("Fm{}", xobj_id.0);
            sheet_resources[si].push((name.clone(), xobj_id));
            // Placement: place the source box origin at (x, y_bottom),
            // applying the page's rotation when it declares one.
            //
            // The rotation is applied around the box origin, and the BBox of
            // the XObject is the ROTATED box, so the placed page occupies the
            // space it visually occupies.
            let (matrix, tx, ty) = match rotate {
                90 => (
                    "0 1 -1 0",
                    x - bbox[1],
                    y_bottom + bbox[0],
                ),
                180 => (
                    "-1 0 0 -1",
                    x + bbox[2],
                    y_bottom + bbox[3],
                ),
                270 => (
                    "0 -1 1 0",
                    x + bbox[3],
                    y_bottom - bbox[2],
                ),
                _ => ("1 0 0 1", x - bbox[0], y_bottom - bbox[1]),
            };
            let cmd = format!("q {matrix} {tx:.3} {ty:.3} cm /{name} Do Q\n");
            sheet_contents[si].extend_from_slice(cmd.as_bytes());

            placements.push(Placement { input: input_idx, page: page_num as usize, sheet: si + 1, x_pt: (x * 1000.0).round() / 1000.0, y_pt: (y_bottom * 1000.0).round() / 1000.0 });
            x += w + gap;
            row_h = row_h.max(h);
        }
    }
    if sheets.is_empty() {
        return Err(YamPdfError::new(INVALID_INPUT, op, "no input pages"));
    }

    // Materialize sheet pages.
    let pages_id = out.new_object_id();
    let mut kids = Vec::new();
    for (si, sid) in sheets.iter().enumerate() {
        let content_id = out.new_object_id();
        let content = std::mem::take(&mut sheet_contents[si]);
        let clen = content.len();
        out.objects.insert(content_id, Object::Stream(Stream::new(
            Dictionary::from_iter(vec![("Length", Object::Integer(clen as i64))]), content)));
        let mut xobjects = Dictionary::new();
        for (name, oid) in std::mem::take(&mut sheet_resources[si]) {
            xobjects.set(name.as_bytes(), Object::Reference(oid));
        }
        let resources = Object::Dictionary(Dictionary::from_iter(vec![("XObject", Object::Dictionary(xobjects))]));
        out.objects.insert(*sid, Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Page".to_vec())),
            ("Parent", Object::Reference(pages_id)),
            ("MediaBox", Object::Array(vec![Object::Integer(0), Object::Integer(0), Object::Real(sheet_w as f32), Object::Real(sheet_h as f32)])),
            ("Contents", Object::Reference(content_id)),
            ("Resources", resources),
        ])));
        kids.push(Object::Reference(*sid));
    }
    let count = kids.len() as i64;
    out.objects.insert(pages_id, Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Pages".to_vec())),
        ("Kids", Object::Array(kids)),
        ("Count", Object::Integer(count)),
    ])));
    let catalog_id = out.new_object_id();
    out.objects.insert(catalog_id, Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    out.trailer.set("Root", Object::Reference(catalog_id));
    out.max_id = out.objects.keys().map(|(id, _)| *id).max().unwrap_or(0) + 1;
    // Every reference of the composed document must resolve: a dangling one
    // is a document that opens in some readers and fails in others.
    assert_resolvable(&out, op)?;
    let mut buf = Vec::new();
    out.save_to(&mut buf).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("compose save: {e}")))?;
    Ok(ComposeResult { pdf: buf, sheets: count as usize, placements })
}