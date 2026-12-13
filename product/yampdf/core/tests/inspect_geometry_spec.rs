//! The inspect reports the PHYSICAL page size: the box a reader sees.
//!
//! The declared MediaBox is not what is on the sheet: a page rotated 90 or
//! 270 degrees shows its sides the other way round, a page that declares a
//! /UserUnit is scaled by it, and a declared CropBox clips its visible area.
//!
//! cargo test --release --test inspect_geometry_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, Stream};

use yampdf::pdf_service::inspect;

/// A one-page PDF with the geometry the caller declares.
///
/// `rotate` is the page's /Rotate, `crop` its /CropBox (in millimetres) and
/// `user_unit` its /UserUnit. Everything is declared on the PAGE, so the
/// inheritance is not what this spec proves.
fn page_with(rotate: Option<i32>, crop: Option<(f64, f64)>, user_unit: Option<f64>) -> Vec<u8> {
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
    // 100 x 50 mm.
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
    if let Some(r) = rotate {
        page.set("Rotate", Object::Integer(r as i64));
    }
    if let Some((w, h)) = crop {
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
    if let Some(u) = user_unit {
        page.set("UserUnit", Object::Real(u));
    }
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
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

fn box_of(pdf: &[u8]) -> (f64, f64) {
    let info = inspect(&pdf, "inspect").expect("the inspect must succeed");
    assert_eq!(info.pages, 1, "the document must have one page");
    info.boxes_mm[0]
}

#[test]
fn a_plain_page_reports_its_declared_box() {
    let (w, h) = box_of(&page_with(None, None, None));
    assert!((w - 100.0).abs() < 0.5, "the width must be the declared one: {w}");
    assert!((h - 50.0).abs() < 0.5, "the height must be the declared one: {h}");
}

#[test]
fn a_rotated_page_reports_its_sides_the_other_way_round() {
    for rotate in [90, 270] {
        let (w, h) = box_of(&page_with(Some(rotate), None, None));
        assert!((w - 50.0).abs() < 0.5, "a page rotated {rotate} is 50mm wide: {w}");
        assert!((h - 100.0).abs() < 0.5, "a page rotated {rotate} is 100mm tall: {h}");
    }
    // 180 degrees keeps the sides: the page is turned, not swapped.
    let (w, h) = box_of(&page_with(Some(180), None, None));
    assert!((w - 100.0).abs() < 0.5, "a page rotated 180 keeps its width: {w}");
    assert!((h - 50.0).abs() < 0.5, "a page rotated 180 keeps its height: {h}");
}

#[test]
fn a_user_unit_scales_the_page() {
    let (w, h) = box_of(&page_with(None, None, Some(2.0)));
    assert!((w - 200.0).abs() < 0.5, "the /UserUnit doubles the width: {w}");
    assert!((h - 100.0).abs() < 0.5, "the /UserUnit doubles the height: {h}");
}

#[test]
fn a_fractional_user_unit_keeps_pdf_real_precision() {
    let unit = 1234.56789;
    let scaled = |points: f64| (points * unit * 25.4 / 72.0 * 1000.0).round() / 1000.0;

    assert_eq!(
        box_of(&page_with(None, None, Some(unit))),
        (scaled(283.0), scaled(142.0)),
    );
}

#[test]
fn a_large_user_unit_rounds_only_after_scaling_and_rotation() {
    let mut document = Document::load_mem(&page_with(Some(90), None, Some(1000.0))).unwrap();
    let page = document.get_pages()[&1];
    let media = [0_i64, 0, 1, 2].map(Object::Integer);
    document.get_dictionary_mut(page).unwrap().set("MediaBox", Object::Array(media.into()));
    let mut pdf = Vec::new();
    document.save_to(&mut pdf).unwrap();

    assert_eq!(box_of(&pdf), (705.556, 352.778));
}

#[test]
fn a_crop_box_is_the_visible_area() {
    let (w, h) = box_of(&page_with(None, Some((60.0, 20.0)), None));
    assert!((w - 60.0).abs() < 0.5, "the CropBox is the visible width: {w}");
    assert!((h - 20.0).abs() < 0.5, "the CropBox is the visible height: {h}");
}

#[test]
fn the_rotation_and_the_user_unit_compose() {
    // A page rotated 90 with a /UserUnit of 2: the sides are swapped AND
    // scaled.
    let (w, h) = box_of(&page_with(Some(90), None, Some(2.0)));
    assert!((w - 100.0).abs() < 0.5, "the sides are swapped and scaled: {w}");
    assert!((h - 200.0).abs() < 0.5, "the sides are swapped and scaled: {h}");
}

#[test]
fn the_rotation_is_applied_the_way_a_reader_applies_it() {
    // A reader turns the page by the rotation MODULO 360. A page turned
    // -90 degrees is turned the same way a page turned 270 degrees is, and
    // a page turned 450 degrees is turned the same way a page turned 90
    // degrees is: the sides are swapped in both cases.
    let negative = box_of(&page_with(Some(-90), None, None));
    let two_seventy = box_of(&page_with(Some(270), None, None));
    assert!(
        (negative.0 - two_seventy.0).abs() < 0.01 && (negative.1 - two_seventy.1).abs() < 0.01,
        "a page turned -90 degrees shows what a page turned 270 degrees shows: {negative:?} vs {two_seventy:?}"
    );
    assert!((negative.0 - 50.0).abs() < 0.5, "the sides are swapped: {negative:?}");

    let over = box_of(&page_with(Some(450), None, None));
    let ninety = box_of(&page_with(Some(90), None, None));
    assert!(
        (over.0 - ninety.0).abs() < 0.01 && (over.1 - ninety.1).abs() < 0.01,
        "a page turned 450 degrees shows what a page turned 90 degrees shows: {over:?} vs {ninety:?}"
    );
    assert!((over.0 - 50.0).abs() < 0.5, "the sides are swapped: {over:?}");
}

#[test]
fn the_rotation_it_reports_is_the_one_it_always_reported() {
    // The normalization must not move the rotations that were already
    // right: 0, 90, 180 and 270 keep the size they had.
    let plain = box_of(&page_with(None, None, None));
    for rotate in [0, 90, 180, 270] {
        let (w, h) = box_of(&page_with(Some(rotate), None, None));
        if rotate == 90 || rotate == 270 {
            assert!((w - 50.0).abs() < 0.5, "a page rotated {rotate} is 50mm wide: {w}");
            assert!((h - 100.0).abs() < 0.5, "a page rotated {rotate} is 100mm tall: {h}");
        } else {
            assert!((w - plain.0).abs() < 0.5, "a page rotated {rotate} keeps its width: {w}");
            assert!((h - plain.1).abs() < 0.5, "a page rotated {rotate} keeps its height: {h}");
        }
    }
}

#[test]
fn the_inherited_crop_box_is_clipped_before_rotation_and_scaling() {
    let mut document = Document::load_mem(&page_with(Some(90), None, Some(2.0))).unwrap();
    let page = document.get_pages()[&1];
    let parent = document.get_dictionary(page).unwrap().get(b"Parent").unwrap().as_reference().unwrap();
    // The reversed inherited CropBox overlaps MediaBox by 72 x 36 pt.
    // Unequal sides prove that rotation acts on the clipped dimensions.
    let crop = [72_i64, 72, -36, 36].map(Object::Integer);
    document.get_dictionary_mut(parent).unwrap().set("CropBox", Object::Array(crop.into()));
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    assert_eq!(box_of(&bytes), (25.4, 50.8));
}

#[test]
fn unusable_crop_geometry_preserves_the_inspection_result_shape() {
    let source = page_with(None, None, None);
    let media = box_of(&source);
    let rectangle = |coordinates: [i64; 4]| Object::Array(coordinates.map(Object::Integer).into());
    for (crop, expected) in [
        (Object::Integer(0), media),
        (rectangle([-500, -500, 500, 500]), media),
        (rectangle([283, 20, 500, 30]), (0.0, 0.0)),
        (rectangle([400, 400, 500, 500]), (0.0, 0.0)),
    ] {
        let mut document = Document::load_mem(&source).unwrap();
        let page = document.get_pages()[&1];
        document.get_dictionary_mut(page).unwrap().set("CropBox", crop);
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        assert_eq!(box_of(&bytes), expected);
    }
}
