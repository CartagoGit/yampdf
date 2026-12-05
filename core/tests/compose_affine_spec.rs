//! The imposition places the page where it belongs.
//!
//! Compose placed a rotated page with four independent translation
//! formulas, and they did not agree with the cell the caller reserved: a
//! 200×100 pt page reserved at (300, 500) landed at (200, 500) when
//! rotated 90 degrees and at (400, 100) when rotated 270 — the first
//! overlaps its neighbour and the second is off the sheet. The /UserUnit
//! scaled the reserved space without scaling the content, so a page in
//! double units was reserved at twice the size and drawn at its original
//! size.
//!
//! The proof transforms the four corners of the page through the matrix
//! the composed sheet actually carries, and checks that they span exactly
//! the cell the caller reserved. That is the promise a reader sees: the
//! page occupies the space it was given, and its content is drawn at the
//! size that space implies.
//!
//! cargo test --release --test compose_affine_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, Stream};
use yampdf::compose_service::{compose, ComposeOptions};

/// A one-page PDF with the geometry the caller declares.
fn page_with_geometry(rotate: Option<i32>, crop: Option<[i64; 4]>, user_unit: Option<f64>) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"BT 12 Tf 20 30 Td (Geometry) Tj ET\n".to_vec();
    content_dict.set("Length", Object::Integer(content.len() as i64));
    doc.objects.insert(content_id, Object::Stream(Stream::new(content_dict, content)));

    let pages_id = doc.new_object_id();
    let page_id = doc.new_object_id();

    let mut page = Dictionary::new();
    page.set("Type", Object::Name(b"Page".to_vec()));
    page.set("Parent", Object::Reference(pages_id));
    page.set(
        "MediaBox",
        Object::Array(vec![
            Object::Integer(0),
            Object::Integer(0),
            Object::Integer(200),
            Object::Integer(100),
        ]),
    );
    page.set("Contents", Object::Reference(content_id));
    if let Some(r) = rotate {
        page.set("Rotate", Object::Integer(r as i64));
    }
    if let Some(c) = crop {
        page.set(
            "CropBox",
            Object::Array(c.iter().map(|v| Object::Integer(*v)).collect()),
        );
    }
    if let Some(u) = user_unit {
        page.set("UserUnit", Object::Real(u as f32));
    }
    doc.objects.insert(page_id, Object::Dictionary(page));

    doc.objects.insert(
        pages_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Pages".to_vec())),
            ("Kids", Object::Array(vec![Object::Reference(page_id)])),
            ("Count", Object::Integer(1)),
        ])),
    );

    let catalog_id = doc.new_object_id();
    doc.objects.insert(
        catalog_id,
        Object::Dictionary(Dictionary::from_iter(vec![(
            "Type",
            Object::Name(b"Catalog".to_vec()),
        ), (
            "Pages",
            Object::Reference(pages_id),
        )])),
    );
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("save");
    out
}

/// The placement matrix the composed sheet carries for its Form XObject.
///
/// The matrix is the whole promise: the four corners of the page's own box
/// go through it, and the rectangle they span is the space the page
/// occupies on the sheet.
fn placement_matrix(pdf: &[u8]) -> [f64; 6] {
    let doc = Document::load_mem(pdf).expect("the composed PDF must load");
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let text = String::from_utf8_lossy(&stream.content).to_string();
        if !text.contains(" cm /Fm") {
            continue;
        }
        // "q <a> <b> <c> <d> <e> <f> cm /Fm0 Do Q"
        let Some(rest) = text.split("q ").nth(1) else { continue };
        let Some(head) = rest.split(" cm").next() else { continue };
        let nums: Vec<f64> = head
            .split_whitespace()
            .filter_map(|v| v.parse::<f64>().ok())
            .collect();
        assert_eq!(nums.len(), 6, "the matrix must have six arguments: {head}");
        return [
            nums[0], nums[1], nums[2], nums[3], nums[4], nums[5],
        ];
    }
    panic!("the composed sheet must place its Form XObject with a matrix");
}

/// The BBox the composed sheet's Form XObject declares.
fn xobject_bbox(pdf: &[u8]) -> [f64; 4] {
    let doc = Document::load_mem(pdf).expect("the composed PDF must load");
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype != b"Form" {
            continue;
        }
        let arr = stream
            .dict
            .get(b"BBox")
            .ok()
            .and_then(|o| o.as_array().ok())
            .expect("the Form XObject must carry a BBox");
        let nums: Vec<f64> = arr
            .iter()
            .filter_map(|v| v.as_float().ok().map(|f| f as f64).or_else(|| v.as_i64().ok().map(|i| i as f64)))
            .collect();
        assert_eq!(nums.len(), 4, "the BBox must have four numbers");
        return [nums[0], nums[1], nums[2], nums[3]];
    }
    panic!("the composed sheet must carry a Form XObject");
}

/// The rectangle the page's four corners span after the placement matrix.
fn placed_bounds(matrix: [f64; 6], bbox: [f64; 4]) -> [f64; 4] {
    let (a, b, c, d, e, f) = (
        matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5],
    );
    let corners = [
        (bbox[0], bbox[1]),
        (bbox[2], bbox[1]),
        (bbox[0], bbox[3]),
        (bbox[2], bbox[3]),
    ];
    let mut xs = Vec::new();
    let mut ys = Vec::new();
    for (x, y) in corners {
        xs.push(a * x + c * y + e);
        ys.push(b * x + d * y + f);
    }
    let x0 = xs.iter().copied().fold(f64::INFINITY, f64::min);
    let x1 = xs.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let y0 = ys.iter().copied().fold(f64::INFINITY, f64::min);
    let y1 = ys.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    [x0, y0, x1, y1]
}

/// Compose one page onto a sheet big enough for it.
fn compose_once(input: Vec<u8>) -> (Vec<u8>, [f64; 2]) {
    let opts = ComposeOptions {
        sheet_pt: [2000.0, 2000.0],
        margin_pt: 0.0,
        gap_pt: 0.0,
    };
    let result = compose(&[input], &opts, "compose").expect("compose must succeed");
    // The placement the caller was told about.
    let p = &result.placements[0];
    (result.pdf, [p.x_pt, p.y_pt])
}

/// The width and height a placed page occupies.
fn occupied_size(bounds: [f64; 4]) -> (f64, f64) {
    (bounds[2] - bounds[0], bounds[3] - bounds[1])
}

#[test]
fn every_rotation_places_the_page_in_its_own_cell() {
    // A 200×100 pt page: for EVERY rotation the corners must span exactly
    // the space the caller reserved — the page's own cell, with its sides
    // swapped when the page is turned.
    for rotate in [0, 90, 180, 270] {
        let (pdf, cell) = compose_once(page_with_geometry(Some(rotate), None, None));
        let matrix = placement_matrix(&pdf);
        let bbox = xobject_bbox(&pdf);
        let bounds = placed_bounds(matrix, bbox);
        let (w, h) = occupied_size(bounds);
        let (expected_w, expected_h) = if rotate == 90 || rotate == 270 {
            (100.0, 200.0)
        } else {
            (200.0, 100.0)
        };
        assert!(
            (w - expected_w).abs() < 0.01 && (h - expected_h).abs() < 0.01,
            "a {rotate} degree page must occupy {expected_w}x{expected_h}pt, it occupies {w}x{h}pt"
        );
        assert!(
            (bounds[0] - cell[0]).abs() < 0.01 && (bounds[1] - cell[1]).abs() < 0.01,
            "a {rotate} degree page must start at the cell's corner ({:?}), it starts at ({}, {})",
            cell,
            bounds[0],
            bounds[1]
        );
    }
}

#[test]
fn a_turned_page_does_not_overlap_its_neighbour() {
    // The bug the audit found: the 90 degree page landed to the LEFT of
    // its cell, on top of the previous one. Two pages on a sheet must
    // occupy two different cells.
    let opts = ComposeOptions {
        sheet_pt: [2000.0, 2000.0],
        margin_pt: 0.0,
        gap_pt: 0.0,
    };
    let rotated = page_with_geometry(Some(90), None, None);
    let plain = page_with_geometry(None, None, None);
    let result = compose(&[rotated, plain], &opts, "compose").expect("compose must succeed");
    let doc = Document::load_mem(&result.pdf).expect("the composed PDF must load");
    // Both pages are placed; their matrices must differ (each page has its
    // own placement) and each must start at its own cell.
    let mut starts = Vec::new();
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let text = String::from_utf8_lossy(&stream.content).to_string();
        if text.contains(" cm /Fm") {
            for line in text.lines() {
                let Some(rest) = line.strip_prefix("q ") else { continue };
                let Some(head) = rest.split(" cm").next() else { continue };
                let nums: Vec<f64> = head
                    .split_whitespace()
                    .filter_map(|v| v.parse::<f64>().ok())
                    .collect();
                if nums.len() == 6 {
                    starts.push((nums[4], nums[5]));
                }
            }
        }
    }
    assert_eq!(starts.len(), 2, "both pages must be placed");
    assert!(
        (starts[0].0 - starts[1].0).abs() > 1.0,
        "the two pages must start at different x positions, both start at {:?}",
        starts
    );
}

#[test]
fn the_user_unit_scales_the_content_and_not_only_the_space() {
    // A page with /UserUnit 2 is twice as big: the space it is reserved
    // AND the content that is drawn in it. Before the fix the space was
    // doubled and the content was not.
    let (pdf, _) = compose_once(page_with_geometry(None, None, Some(2.0)));
    let matrix = placement_matrix(&pdf);
    let bbox = xobject_bbox(&pdf);
    let bounds = placed_bounds(matrix, bbox);
    let (w, h) = occupied_size(bounds);
    assert!(
        (w - 400.0).abs() < 0.01 && (h - 200.0).abs() < 0.01,
        "a page in double units must occupy 400x200pt, it occupies {w}x{h}pt"
    );
    // The CONTENT is scaled too: the matrix's linear part is the scale.
    let scale = (matrix[0] * matrix[0] + matrix[1] * matrix[1]).sqrt();
    assert!(
        (scale - 2.0).abs() < 0.01,
        "the content of a page in double units must be drawn twice as big, the scale is {scale}"
    );
    // And the BBox stays the page's OWN box: the transform lives in the
    // placement, not in the XObject.
    assert!(
        (bbox[2] - bbox[0] - 200.0).abs() < 0.01,
        "the BBox must be the page's own box, it is {bbox:?}"
    );
}

#[test]
fn a_page_without_rotation_keeps_its_placement() {
    // The pages that declare no rotation and no /UserUnit must not move:
    // the matrix is the identity plus the translation.
    let (pdf, cell) = compose_once(page_with_geometry(None, None, None));
    let matrix = placement_matrix(&pdf);
    assert!(
        (matrix[0] - 1.0).abs() < 0.001
            && matrix[1].abs() < 0.001
            && matrix[2].abs() < 0.001
            && (matrix[3] - 1.0).abs() < 0.001,
        "an unrotated page keeps the identity transform: {matrix:?}"
    );
    let bbox = xobject_bbox(&pdf);
    let bounds = placed_bounds(matrix, bbox);
    assert!(
        (bounds[0] - cell[0]).abs() < 0.01 && (bounds[1] - cell[1]).abs() < 0.01,
        "an unrotated page must start at the cell's corner: {bounds:?} vs {cell:?}"
    );
}

#[test]
fn a_cropped_page_is_placed_by_its_crop_box() {
    // The CropBox is the visible area: a cropped page occupies the space
    // of its CROP box, not of its MediaBox.
    let (pdf, _) = compose_once(page_with_geometry(None, Some([20, 10, 120, 60]), None));
    let matrix = placement_matrix(&pdf);
    let bbox = xobject_bbox(&pdf);
    let bounds = placed_bounds(matrix, bbox);
    let (w, h) = occupied_size(bounds);
    assert!(
        (w - 100.0).abs() < 0.01 && (h - 50.0).abs() < 0.01,
        "a cropped page must occupy its crop box (100x50pt), it occupies {w}x{h}pt"
    );
}
