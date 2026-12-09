//! The merged page keeps the rotation and the crop box it INHERITED.
//!
//! The merge's page tree is flat: the source's /Pages nodes are not copied,
//! so a value a page inherits has to be written ON THE PAGE or it is lost.
//! The merge already does it for the /MediaBox and the /Resources; the
//! /Rotate, the /CropBox and the /UserUnit join them.
//!
//! cargo test --release --test merge_geometry_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, Stream};

use yampdf::pdf_service::{inspect, merge, merge_bytes};

/// A one-page PDF whose geometry lives on the PAGE TREE.
///
/// `rotate` and `crop` are declared by the tree (the page INHERITS them);
/// `own_rotate` and `own_crop` are declared by the page itself.
fn page_with_inherited_geometry(
    rotate: Option<i32>,
    crop: Option<(f64, f64)>,
    own_rotate: Option<i32>,
    own_crop: Option<(f64, f64)>,
) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"BT /F1 12 Tf 20 30 Td (x) Tj ET\n".to_vec();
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
            Object::Integer((100.0_f64 * 72.0_f64 / 25.4_f64).round() as i64),
            Object::Integer((50.0_f64 * 72.0_f64 / 25.4_f64).round() as i64),
        ]),
    );
    page.set("Contents", Object::Reference(content_id));
    if let Some(r) = own_rotate {
        page.set("Rotate", Object::Integer(r as i64));
    }
    if let Some((w, h)) = own_crop {
        page.set(
            "CropBox",
            Object::Array(vec![
                Object::Integer(0),
                Object::Integer(0),
                Object::Integer((w * 72.0_f64 / 25.4_f64).round() as i64),
                Object::Integer((h * 72.0_f64 / 25.4_f64).round() as i64),
            ]),
        );
    }
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    // The geometry the page INHERITS.
    if let Some(r) = rotate {
        pages.set("Rotate", Object::Integer(r as i64));
    }
    if let Some((w, h)) = crop {
        pages.set(
            "CropBox",
            Object::Array(vec![
                Object::Integer(0),
                Object::Integer(0),
                Object::Integer((w * 72.0_f64 / 25.4_f64).round() as i64),
                Object::Integer((h * 72.0_f64 / 25.4_f64).round() as i64),
            ]),
        );
    }
    doc.objects.insert(pages_id, Object::Dictionary(pages));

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

/// The merged document's page, as a dictionary.
fn merged_page(pdf: &[u8]) -> Dictionary {
    let doc = Document::load_mem(pdf).expect("the merged PDF must load");
    let page_id = doc.get_pages().values().next().copied().expect("one page");
    doc.get_object(page_id).unwrap().as_dict().unwrap().clone()
}

fn merged_box(pdf: &[u8]) -> (f64, f64) {
    let info = inspect(pdf, "inspect").expect("the inspect must succeed");
    info.boxes_mm[0]
}

#[test]
fn the_merged_page_keeps_the_rotation_it_inherited() {
    let src = page_with_inherited_geometry(Some(90), None, None, None);
    let merged = merge(&[src], "merge").expect("merge must succeed");
    let page = merged_page(&merged);
    assert!(
        page.get(b"Rotate").is_ok(),
        "the merged page must carry the rotation it inherited"
    );
    // The inspect reads the physical size: a page rotated 90 shows its
    // sides the other way round.
    let (w, h) = merged_box(&merged);
    assert!((w - 50.0).abs() < 0.5, "the merged page must be 50mm wide: {w}");
    assert!((h - 100.0).abs() < 0.5, "the merged page must be 100mm tall: {h}");
}

#[test]
fn the_merged_page_keeps_the_crop_box_it_inherited() {
    let src = page_with_inherited_geometry(None, Some((60.0, 20.0)), None, None);
    let merged = merge(&[src], "merge").expect("merge must succeed");
    let page = merged_page(&merged);
    assert!(
        page.get(b"CropBox").is_ok(),
        "the merged page must carry the crop box it inherited"
    );
    let (w, h) = merged_box(&merged);
    assert!((w - 60.0).abs() < 0.5, "the visible width must be the crop box: {w}");
    assert!((h - 20.0).abs() < 0.5, "the visible height must be the crop box: {h}");
}

#[test]
fn a_page_that_declares_its_own_geometry_keeps_it() {
    // The page says 180 and its own crop box; the tree says 90 and another.
    // The merge must not overwrite what the page says.
    let src = page_with_inherited_geometry(Some(90), Some((60.0, 20.0)), Some(180), Some((80.0, 30.0)));
    let merged = merge(&[src], "merge").expect("merge must succeed");
    let page = merged_page(&merged);
    let rotate = page.get(b"Rotate").expect("the page declares its own rotation");
    assert_eq!(rotate, &Object::Integer(180), "the page's own rotation must win");
    let (w, h) = merged_box(&merged);
    assert!((w - 80.0).abs() < 0.5, "the page's own crop box must win: {w}");
    assert!((h - 30.0).abs() < 0.5, "the page's own crop box must win: {h}");
}

#[test]
fn a_plain_page_merges_as_before() {
    let src = page_with_inherited_geometry(None, None, None, None);
    let merged = merge(&[src], "merge").expect("merge must succeed");
    let (w, h) = merged_box(&merged);
    assert!((w - 100.0).abs() < 0.5, "the declared width must survive: {w}");
    assert!((h - 50.0).abs() < 0.5, "the declared height must survive: {h}");
}

#[test]
fn borrowed_and_owned_merge_keep_the_same_inherited_geometry_and_resources() {
    let source = page_with_inherited_geometry(
        Some(90),
        Some((60.0, 20.0)),
        None,
        None,
    );
    let mut document = Document::load_mem(&source).expect("load the geometry fixture");
    let font_id = document.new_object_id();
    document.objects.insert(
        font_id,
        Object::Dictionary(Dictionary::from_iter([
            ("Type", Object::Name(b"Font".to_vec())),
            ("Subtype", Object::Name(b"Type1".to_vec())),
            ("BaseFont", Object::Name(b"Helvetica".to_vec())),
        ])),
    );
    let page_id = *document.get_pages().values().next().expect("one page");
    let pages_id = document
        .get_object(page_id)
        .and_then(Object::as_dict)
        .and_then(|page| page.get(b"Parent"))
        .and_then(Object::as_reference)
        .expect("page parent");
    let pages = document
        .get_object_mut(pages_id)
        .and_then(Object::as_dict_mut)
        .expect("pages dictionary");
    pages.set("UserUnit", Object::Real(2.0));
    pages.set(
        "Resources",
        Object::Dictionary(Dictionary::from_iter([(
            "Font",
            Object::Dictionary(Dictionary::from_iter([(
                "F1",
                Object::Reference(font_id),
            )])),
        )])),
    );
    let mut source = Vec::new();
    document.save_to(&mut source).expect("save the enriched fixture");

    let owned = merge(&[source.clone()], "merge").expect("owned merge");
    let borrowed = merge_bytes(&[source.as_slice()], "merge").expect("borrowed merge");
    assert_eq!(borrowed, owned);
    assert_eq!(merged_box(&borrowed), merged_box(&owned));

    let page = merged_page(&borrowed);
    assert_eq!(page.get(b"Rotate").and_then(Object::as_i64).ok(), Some(90));
    assert!(page.get(b"CropBox").is_ok());
    assert!(matches!(
        page.get(b"UserUnit"),
        Ok(Object::Real(value)) if (f64::from(*value) - 2.0).abs() < 0.001
    ));
    let resources = page
        .get(b"Resources")
        .and_then(Object::as_dict)
        .expect("materialized resources");
    assert!(resources.get(b"Font").is_ok());
}
