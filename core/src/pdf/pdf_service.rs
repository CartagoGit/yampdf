//! PDF backend — structural operations via lopdf, pure in-process (no engine).
//! NO browser, NO Docker, NO external process: pure in-process PDF ops.
//! Parity contract (tested against the qpdf oracle):
//!  - merge preserves source MediaBoxes exactly (mixed sizes, order kept)
//!  - split uses 1-based public ranges ('1-3', '4', '5-')
//!  - inspect reports real page count, mm dimensions, encryption flag
//!  - damaged/invalid PDFs → PDF_INVALID; empty inputs → INVALID_INPUT
//! Signatures: modifying a PDF invalidates signatures (documented warning).

use lopdf::{Dictionary, Document, Object, ObjectId};
use std::collections::BTreeMap;

use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT, IO_ERROR, PDF_INVALID};
use crate::pdf::image_dedup_service::{deduplicate_image_xobjects, reencode_rgb_image_xobjects};

const PT_PER_MM: f64 = 72.0 / 25.4;

/// The most pages a repeat may produce. Every page of a repeated document
/// is a page dictionary, so a job that asks for ten billion of them would
/// ask for ten billion dictionaries.
pub const MAX_REPEAT_PAGES: usize = 100_000;

/// The keys a page INHERITS from the page tree: the visible box, the turn
/// and the scale. A repeated document has a FLAT page tree, so the
/// inherited state has to be written on the page itself.
const INHERITED_PAGE_KEYS: [&[u8]; 3] = [b"CropBox", b"Rotate", b"UserUnit"];

#[derive(Debug, Clone)]
pub struct InspectResult {
    pub pages: usize,
    pub boxes_mm: Vec<(f64, f64)>,
    pub encrypted: bool,
}

fn load(bytes: &[u8], op: &str) -> Result<Document, YamPdfError> {
    if bytes.len() < 5 || &bytes[..5] != b"%PDF-" {
        return Err(YamPdfError::new(PDF_INVALID, op, "not a PDF (missing %PDF- header)"));
    }
    Document::load_mem(bytes)
        .map_err(|e| YamPdfError::new(PDF_INVALID, op, format!("damaged PDF: {e}").chars().take(300).collect::<String>()))
}

fn num(obj: &Object) -> Option<f64> {
    match obj {
        Object::Integer(i) => Some(*i as f64),
        Object::Real(r) => Some(*r as f64),
        _ => None,
    }
}

/// Page MediaBox in mm, inheriting from /Pages ancestors when absent.
fn page_box_mm(doc: &Document, page_id: ObjectId) -> (f64, f64) {
    let mut current = Some(page_id);
    while let Some(id) = current {
        let Ok(obj) = doc.get_object(id) else { break };
        let Ok(dict) = obj.as_dict() else { break };
        if let Ok(mb) = dict.get(b"MediaBox") {
            if let Ok(arr) = mb.as_array() {
                if arr.len() == 4 {
                    if let (Some(x0), Some(y0), Some(x1), Some(y1)) =
                        (num(&arr[0]), num(&arr[1]), num(&arr[2]), num(&arr[3]))
                    {
                        return (
                            ((x1 - x0) / PT_PER_MM * 1000.0).round() / 1000.0,
                            ((y1 - y0) / PT_PER_MM * 1000.0).round() / 1000.0,
                        );
                    }
                }
            }
        }
        current = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    (0.0, 0.0)
}

/// The box a reader SEES, in millimetres.
///
/// The declared MediaBox is not what is on the sheet: a page rotated 90 or
/// 270 degrees shows its sides the other way round, a page that declares a
/// /UserUnit is scaled by it, and a page whose visible area is a CropBox
/// shows that box, not the whole sheet. All three are inherited from the
/// page tree, exactly like the MediaBox is.
fn physical_box_mm(doc: &Document, page_id: ObjectId) -> (f64, f64) {
    // The visible box: the CropBox when the page declares one.
    let crop = inherited_box(doc, page_id, b"CropBox");
    let media = inherited_box(doc, page_id, b"MediaBox");
    let (w, h) = crop.unwrap_or(media.unwrap_or((0.0, 0.0)));
    // The rotation swaps the sides. A reader turns the page by the
    // rotation MODULO 360: a page turned -90 degrees is turned the same
    // way a page turned 270 degrees is, and a page turned 450 degrees is
    // turned the same way a page turned 90 degrees is.
    let rotate = inherited_number(doc, page_id, b"Rotate").unwrap_or(0.0) as i64;
    let rotate = rotate.rem_euclid(360);
    let (w, h) = if rotate == 90 || rotate == 270 { (h, w) } else { (w, h) };
    // The /UserUnit scales the page.
    let unit = inherited_number(doc, page_id, b"UserUnit").unwrap_or(1.0);
    if unit <= 0.0 {
        return (w, h);
    }
    (
        (w * unit * 1000.0).round() / 1000.0,
        (h * unit * 1000.0).round() / 1000.0,
    )
}

/// The size of an inherited box, in millimetres: (width, height).
fn inherited_box(doc: &Document, page_id: ObjectId, key: &[u8]) -> Option<(f64, f64)> {
    let mut current = Some(page_id);
    while let Some(id) = current {
        let Ok(obj) = doc.get_object(id) else { break };
        let Ok(dict) = obj.as_dict() else { break };
        if let Ok(value) = dict.get(key) {
            if let Ok(arr) = value.as_array() {
                if arr.len() == 4 {
                    if let (Some(x0), Some(y0), Some(x1), Some(y1)) =
                        (num(&arr[0]), num(&arr[1]), num(&arr[2]), num(&arr[3]))
                    {
                        return Some((
                            ((x1 - x0) / PT_PER_MM * 1000.0).round() / 1000.0,
                            ((y1 - y0) / PT_PER_MM * 1000.0).round() / 1000.0,
                        ));
                    }
                }
            }
        }
        current = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    None
}

/// An inherited number: the page's own value, or the closest ancestor's.
fn inherited_number(doc: &Document, page_id: ObjectId, key: &[u8]) -> Option<f64> {
    let mut current = Some(page_id);
    while let Some(id) = current {
        let Ok(obj) = doc.get_object(id) else { break };
        let Ok(dict) = obj.as_dict() else { break };
        if let Ok(value) = dict.get(key) {
            if let Some(n) = num(value) {
                return Some(n);
            }
        }
        current = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    None
}

/// The value a page INHERITS for a key: its own, or the closest
/// ancestor's. The merged tree is flat, so an inherited value has to be
/// written on the page itself.
fn inherited_value(doc: &Document, page_id: ObjectId, key: &[u8]) -> Option<Object> {
    let mut current = Some(page_id);
    while let Some(id) = current {
        let Ok(obj) = doc.get_object(id) else { break };
        let Ok(dict) = obj.as_dict() else { break };
        if let Ok(value) = dict.get(key) {
            return Some(value.clone());
        }
        current = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
    }
    None
}

/// Inspect real page count, dimensions (mm) and encryption — no engine.
pub fn inspect(bytes: &[u8], op: &str) -> Result<InspectResult, YamPdfError> {
    let doc = load(bytes, op)?;
    let pages = doc.get_pages(); // BTreeMap<page_number, ObjectId> in order
    let boxes_mm: Vec<(f64, f64)> = pages.values().map(|id| physical_box_mm(&doc, *id)).collect();
    Ok(InspectResult { pages: pages.len(), boxes_mm, encrypted: doc.is_encrypted() })
}

/// Remap every indirect reference in `obj` through `mapping` (in place).
fn remap(obj: &mut Object, mapping: &BTreeMap<ObjectId, ObjectId>) {
    match obj {
        Object::Reference(id) => {
            if let Some(n) = mapping.get(id) { *id = *n; }
        }
        Object::Array(arr) => { for o in arr.iter_mut() { remap(o, mapping); } }
        Object::Dictionary(d) => { for (_, o) in d.iter_mut() { remap(o, mapping); } }
        Object::Stream(s) => { for (_, o) in s.dict.iter_mut() { remap(o, mapping); } }
        _ => {}
    }
}

pub fn optimize_rendered_pdf(bytes: &[u8], op: &str) -> Result<Vec<u8>, YamPdfError> {
    let mut doc = load(bytes, op)?;
    if doc.is_encrypted() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the source is encrypted; decrypt first"));
    }
    deduplicate_image_xobjects(&mut doc);
    reencode_rgb_image_xobjects(&mut doc);
    deduplicate_image_xobjects(&mut doc);
    let mut buffer = Vec::new();
    doc.save_to(&mut buffer).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("image optimization save: {e}")))?;
    Ok(buffer)
}

/// Concatenate PDFs in order; mixed sizes preserve source MediaBoxes.
/// Pure in-process page-tree merge: objects are renumbered into the output
/// document, references remapped, page order and boxes untouched. Inherited
/// MediaBox/Resources are materialized per page using the per-input mapping.
pub fn merge(inputs: &[Vec<u8>], op: &str) -> Result<Vec<u8>, YamPdfError> {
    merge_pages(inputs, op, false)
}

/// Concatenate corresponding pages across documents (A1, B1, A2, B2), then
/// continue with the documents that have extra pages. Source objects are
/// copied once per document, just like a normal merge.
pub fn interleave(inputs: &[Vec<u8>], op: &str) -> Result<Vec<u8>, YamPdfError> {
    merge_pages(inputs, op, true)
}

fn merge_pages(inputs: &[Vec<u8>], op: &str, interleaved: bool) -> Result<Vec<u8>, YamPdfError> {
    if inputs.is_empty() {
        return Err(YamPdfError::new(INVALID_INPUT, op, "merge requires at least one input"));
    }
    let mut out = Document::with_version("1.5");
    let mut pages_by_input: Vec<Vec<ObjectId>> = Vec::with_capacity(inputs.len());

    for (i, bytes) in inputs.iter().enumerate() {
        let src = load(bytes, op)?;
        if src.is_encrypted() {
            return Err(YamPdfError::new(PDF_INVALID, op, format!("input {i} is encrypted; decrypt first")));
        }
        // 1. copy every object with a fresh id, recording the mapping
        let mut mapping: BTreeMap<ObjectId, ObjectId> = BTreeMap::new();
        for (old_id, obj) in &src.objects {
            let new_id = out.new_object_id();
            mapping.insert(*old_id, new_id);
            out.objects.insert(new_id, obj.clone());
        }
        // 2. remap references inside the copied objects
        for new_id in mapping.values() {
            if let Some(obj) = out.objects.get_mut(new_id) { remap(obj, &mapping); }
        }
        // 3. materialize inherited MediaBox/Resources/Rotate/CropBox on each
        //    page BEFORE flattening (the new flat parent carries no ancestor
        //    state).
        let mut input_pages = Vec::new();
        for (_num, old_page_id) in src.get_pages() {
            let new_page_id = mapping[&old_page_id];
            // effective box from the source tree
            let (w, h) = page_box_mm(&src, old_page_id);
            // effective resources: walk source ancestors
            let mut inherited_res: Option<Object> = None;
            let mut cur = Some(old_page_id);
            while let Some(id) = cur {
                let Ok(dict) = src.get_object(id).and_then(|o| o.as_dict()) else { break };
                if let Ok(res) = dict.get(b"Resources") { inherited_res = Some(res.clone()); break; }
                cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
            }
            // The GEOMETRY the page inherits: the rotation, the crop box and
            // the unit. The merged tree is flat, so an inherited value must
            // be written ON THE PAGE or it is lost.
            let inherited_rotate = inherited_value(&src, old_page_id, b"Rotate");
            let inherited_crop = inherited_value(&src, old_page_id, b"CropBox");
            let inherited_unit = inherited_value(&src, old_page_id, b"UserUnit");
            if let Some(Object::Dictionary(d)) = out.objects.get_mut(&new_page_id) {
                if d.get(b"MediaBox").is_err() {
                    d.set("MediaBox", Object::Array(vec![
                        Object::Integer(0), Object::Integer(0),
                        Object::Real((w * PT_PER_MM) as f32), Object::Real((h * PT_PER_MM) as f32),
                    ]));
                }
                if d.get(b"Resources").is_err() {
                    if let Some(mut res) = inherited_res {
                        remap(&mut res, &mapping);
                        d.set("Resources", res);
                    }
                }
                // A page that declares its own geometry keeps it: only the
                // INHERITED values are materialized here.
                let inherited: [( &[u8], Option<Object> ); 3] = [
                    (b"Rotate", inherited_rotate),
                    (b"CropBox", inherited_crop),
                    (b"UserUnit", inherited_unit),
                ];
                for (key, value) in inherited {
                    if let Some(value) = value {
                        if d.get(key).is_err() {
                            d.set(key, value);
                        }
                    }
                }
            }
            input_pages.push(new_page_id);
        }
        pages_by_input.push(input_pages);
    }

    let page_ids = if interleaved {
        let max_pages = pages_by_input.iter().map(Vec::len).max().unwrap_or(0);
        let mut ordered = Vec::with_capacity(pages_by_input.iter().map(Vec::len).sum());
        for page_index in 0..max_pages {
            for input_pages in &pages_by_input {
                if let Some(page_id) = input_pages.get(page_index) {
                    ordered.push(*page_id);
                }
            }
        }
        ordered
    } else {
        pages_by_input.into_iter().flatten().collect()
    };

    // Build a fresh flat page tree in the output document.
    let pages_id = out.new_object_id();
    for pid in &page_ids {
        if let Some(Object::Dictionary(d)) = out.objects.get_mut(pid) {
            d.set("Parent", Object::Reference(pages_id));
        }
    }
    let count = page_ids.len() as i64;
    out.objects.insert(pages_id, Object::Dictionary(lopdf::Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Pages".to_vec())),
        ("Kids", Object::Array(page_ids.into_iter().map(Object::Reference).collect())),
        ("Count", Object::Integer(count)),
    ])));
    let catalog_id = out.new_object_id();
    out.objects.insert(catalog_id, Object::Dictionary(lopdf::Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    out.trailer.set("Root", Object::Reference(catalog_id));
    out.max_id = out.objects.keys().map(|(id, _)| *id).max().unwrap_or(0) + 1;

    deduplicate_image_xobjects(&mut out);

    let mut buf = Vec::new();
    out.save_to(&mut buf).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("merge save: {e}")))?;
    Ok(buf)
}

/// Repeat a document `count` times.
///
/// The merge copies EVERY object of EVERY input, so repeating a document N
/// times copies its body N times: a 700 KB document repeated 1000 times
/// writes a 700 MB PDF whose body is a thousand times bigger than it needs
/// to be. The repeated document does not need that: the BODY is imported
/// ONCE and every page points at it, so the output grows with the page count
/// (a page dictionary each) and not with the body.
///
/// The pages are NEW page dictionaries, not the same page object repeated:
/// a page that appears twice in the page tree is unusual and some readers
/// dislike it, while distinct page dictionaries that point at the same body
/// are the ordinary PDF shape.
pub fn repeat(bytes: &[u8], count: usize, op: &str) -> Result<Vec<u8>, YamPdfError> {
    if count == 0 {
        return Err(YamPdfError::new(INVALID_INPUT, op, "repeat requires a count of at least 1"));
    }
    let src = load(bytes, op)?;
    if src.is_encrypted() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the source is encrypted; decrypt first"));
    }
    let mut out = Document::with_version("1.5");

    // 1. copy every object of the source ONCE, recording the mapping
    let mut mapping: BTreeMap<ObjectId, ObjectId> = BTreeMap::new();
    for (old_id, obj) in &src.objects {
        let new_id = out.new_object_id();
        mapping.insert(*old_id, new_id);
        out.objects.insert(new_id, obj.clone());
    }
    // 2. remap the references inside the copied objects
    for new_id in mapping.values() {
        if let Some(obj) = out.objects.get_mut(new_id) {
            remap(obj, &mapping);
        }
    }

    // 3. the pages: the source's page dictionaries, materialized ONCE as
    //    templates and then copied per repetition. Only the dictionary is
    //    new; the content streams, the fonts and the images are shared by
    //    every page.
    //
    //    The templates are prepared BEFORE the repetitions, so the repeated
    //    document reads the source's page sequence ONCE PER REPETITION: a
    //    three-page document repeated twice is A B C A B C, and not
    //    A A A B B B.
    let pages_id = out.new_object_id();
    let mut templates: Vec<Dictionary> = Vec::new();
    for old_page_id in src.get_pages().values().copied() {
        let new_page_id = mapping[&old_page_id];
        // the effective box from the source tree
        let (w, h) = page_box_mm(&src, old_page_id);
        // the effective resources: walk the source ancestors
        let mut inherited_res: Option<Object> = None;
        let mut cur = Some(old_page_id);
        while let Some(id) = cur {
            let Ok(dict) = src.get_object(id).and_then(|o| o.as_dict()) else { break };
            if let Ok(res) = dict.get(b"Resources") { inherited_res = Some(res.clone()); break; }
            cur = dict.get(b"Parent").ok().and_then(|p| p.as_reference().ok());
        }
        let template = match out.objects.get(&new_page_id) {
            Some(Object::Dictionary(d)) => {
                let mut d = d.clone();
                // materialize the inherited state BEFORE the pages are copied:
                // the new flat parent carries no ancestor state.
                if d.get(b"MediaBox").is_err() {
                    d.set("MediaBox", Object::Array(vec![
                        Object::Integer(0), Object::Integer(0),
                        Object::Real((w * PT_PER_MM) as f32), Object::Real((h * PT_PER_MM) as f32),
                    ]));
                }
                if d.get(b"Resources").is_err() {
                    if let Some(mut res) = inherited_res {
                        remap(&mut res, &mapping);
                        d.set("Resources", res);
                    }
                }
                // the visible box, the turn and the scale are INHERITED too:
                // a page that takes its CropBox, its Rotate or its UserUnit
                // from the page tree must carry it on its own, because the
                // flat tree has no ancestor left to inherit it from.
                for key in INHERITED_PAGE_KEYS {
                    if d.get(key).is_err() {
                        if let Some(mut value) = inherited_value(&src, old_page_id, key) {
                            remap(&mut value, &mapping);
                            d.set(key, value);
                        }
                    }
                }
                d
            }
            _ => continue,
        };
        templates.push(template);
    }
    if templates.is_empty() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the document has no page to repeat"));
    }
    // the bound is on the TOTAL number of pages: the pages of the document
    // multiplied by the count, because every page is a dictionary and a job
    // that asks for ten billion of them asks for ten billion dictionaries.
    let total = templates.len().saturating_mul(count);
    if total > MAX_REPEAT_PAGES {
        return Err(YamPdfError::new(
            INVALID_INPUT,
            op,
            format!(
                "the repeat asks for too many pages: {} pages repeated {count} times is {total} pages (the maximum is {MAX_REPEAT_PAGES})",
                templates.len()
            ),
        ));
    }
    let mut page_ids: Vec<ObjectId> = Vec::new();
    for _ in 0..count {
        for template in &templates {
            let mut page = template.clone();
            page.set("Parent", Object::Reference(pages_id));
            let id = out.new_object_id();
            out.objects.insert(id, Object::Dictionary(page));
            page_ids.push(id);
        }
    }

    // 4. the fresh flat page tree
    let total = page_ids.len() as i64;
    out.objects.insert(pages_id, Object::Dictionary(lopdf::Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Pages".to_vec())),
        ("Kids", Object::Array(page_ids.into_iter().map(Object::Reference).collect())),
        ("Count", Object::Integer(total)),
    ])));
    let catalog_id = out.new_object_id();
    out.objects.insert(catalog_id, Object::Dictionary(lopdf::Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    out.trailer.set("Root", Object::Reference(catalog_id));
    out.max_id = out.objects.keys().map(|(id, _)| *id).max().unwrap_or(0) + 1;

    deduplicate_image_xobjects(&mut out);

    let mut buf = Vec::new();
    out.save_to(&mut buf).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("repeat save: {e}")))?;
    Ok(buf)
}

/// Split by explicit 1-based ranges (e.g. '1-3', '4', '5-'); returns PDFs.
pub fn split(bytes: &[u8], ranges: &[String], op: &str) -> Result<Vec<Vec<u8>>, YamPdfError> {
    if ranges.is_empty() {
        return Err(YamPdfError::new(INVALID_INPUT, op, "split requires at least one range"));
    }
    let info = inspect(bytes, op)?;
    let mut parsed: Vec<(usize, usize)> = Vec::new();
    for r in ranges {
        let (from, to) = if let Some(rest) = r.strip_suffix('-') {
            let a: usize = rest.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            (a, info.pages)
        } else if let Some((a, b)) = r.split_once('-') {
            let a: usize = a.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            let b: usize = b.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            (a, b)
        } else {
            let a: usize = r.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            (a, a)
        };
        if from < 1 || to > info.pages || from > to {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!("range out of bounds: {r} (pages={})", info.pages)));
        }
        parsed.push((from, to));
    }
    // Extract each range by deleting the other pages from a fresh copy.
    let mut outs = Vec::new();
    for (from, to) in parsed {
        let mut doc = load(bytes, op)?;
        let pages: Vec<u32> = doc.get_pages().keys().copied().collect();
        let drop: Vec<u32> = pages.into_iter().filter(|n| *n < from as u32 || *n > to as u32).collect();
        doc.delete_pages(&drop);
        let mut buf = Vec::new();
        doc.save_to(&mut buf).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("split save: {e}")))?;
        outs.push(buf);
    }
    Ok(outs)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_non_pdf() {
        let e = inspect(b"hello world", "inspect").unwrap_err();
        assert_eq!(e.code, PDF_INVALID);
    }

    #[test]
    fn merge_empty_rejected() {
        let e = merge(&[], "merge").unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
    }

    #[test]
    fn split_empty_rejected() {
        let e = split(b"%PDF-1.4 junk", &[], "split").unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
    }
}