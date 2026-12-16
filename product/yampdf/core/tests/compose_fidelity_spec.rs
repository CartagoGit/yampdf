//! Compose fidelity — a page keeps what it declares or inherits.
//!
//! A valid PDF may declare its /Resources once, on the page tree, and let
//! every page below inherit them. Compose used to read only the page's own
//! dictionary, so an inherited resource was DROPPED and the imposed page
//! lost its fonts and images.
//!
//! cargo test --release --test compose_fidelity_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, Stream};
use yampdf::compose_service::{compose, ComposeOptions};

/// A one-page PDF whose /Resources live on the PAGE TREE, not on the page.
fn page_with_inherited_resources() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let font_id = doc.new_object_id();
    let mut font_dict = Dictionary::new();
    font_dict.set("Type", Object::Name(b"Font".to_vec()));
    font_dict.set("Subtype", Object::Name(b"Type1".to_vec()));
    font_dict.set("BaseFont", Object::Name(b"Helvetica".to_vec()));
    doc.objects.insert(font_id, Object::Dictionary(font_dict));

    // The font lives in the resources of the PAGE TREE.
    let mut res = Dictionary::new();
    res.set(
        "Font",
        Object::Dictionary(Dictionary::from_iter(vec![(
            "F1",
            Object::Reference(font_id),
        )])),
    );

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"BT /F1 12 Tf 20 30 Td (Inherited) Tj ET\n".to_vec();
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
    // NO /Resources on the page: it inherits them.
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    pages.set("Resources", Object::Dictionary(res));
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


/// A one-page PDF whose /Rotate is INHERITED from the page tree.
///
/// The page declares no /Rotate at all: the rotation lives in the /Pages
/// node, which every page below inherits. A page that inherits a
/// rotation is DISPLAYED rotated — a reader turns it — so the sheet must
/// place it turned, whatever the page's own dictionary says (nothing).
fn page_with_inherited_rotation() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"BT 12 Tf 20 30 Td (Inherited rotation) Tj ET\n".to_vec();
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
    // NO /Rotate on the page: it inherits the one the tree declares.
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    // The rotation is HERE, in the tree: every page below inherits it.
    pages.set("Rotate", Object::Integer(90));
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

/// A one-page PDF that declares its OWN /Resources while the page tree
/// declares a DIFFERENT one under the same name.
///
/// The page's own resources are the effective ones: a page that declares
/// /Resources does not inherit the tree's. The two dictionaries carry the
/// same font name with different faces, so the composed sheet says which one
/// it used.
fn page_with_own_and_inherited_resources() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    // The font the PAGE declares.
    let own_font_id = doc.new_object_id();
    let mut own_font = Dictionary::new();
    own_font.set("Type", Object::Name(b"Font".to_vec()));
    own_font.set("Subtype", Object::Name(b"Type1".to_vec()));
    own_font.set("BaseFont", Object::Name(b"Helvetica".to_vec()));
    doc.objects.insert(own_font_id, Object::Dictionary(own_font));

    // The font the PAGE TREE declares: the same name, another face.
    let inherited_font_id = doc.new_object_id();
    let mut inherited_font = Dictionary::new();
    inherited_font.set("Type", Object::Name(b"Font".to_vec()));
    inherited_font.set("Subtype", Object::Name(b"Type1".to_vec()));
    inherited_font.set("BaseFont", Object::Name(b"Times-Roman".to_vec()));
    doc.objects.insert(inherited_font_id, Object::Dictionary(inherited_font));

    let mut own_res = Dictionary::new();
    own_res.set(
        "Font",
        Object::Dictionary(Dictionary::from_iter(vec![(
            "F1",
            Object::Reference(own_font_id),
        )])),
    );
    let mut inherited_res = Dictionary::new();
    inherited_res.set(
        "Font",
        Object::Dictionary(Dictionary::from_iter(vec![(
            "F1",
            Object::Reference(inherited_font_id),
        )])),
    );

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"BT /F1 12 Tf 20 30 Td (Own) Tj ET\n".to_vec();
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
    // The page declares its OWN resources: they are the effective ones.
    page.set("Resources", Object::Dictionary(own_res));
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    // The tree declares another font under the same name: the page must not
    // inherit it.
    pages.set("Resources", Object::Dictionary(inherited_res));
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

/// A one-page PDF with the geometry the caller declares: an optional
/// /Rotate, an optional /CropBox and an optional /UserUnit.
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
        page.set("UserUnit", Object::Real(u));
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

/// The placement matrix of the composed sheet's XObject.
fn composed_matrix(pdf: &[u8]) -> String {
    let doc = Document::load_mem(pdf).expect("the composed PDF must load");
    let mut content = Vec::new();
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype != b"Form" {
            continue;
        }
        // The sheet's content stream draws the XObject with a matrix.
        for (_id2, obj2) in doc.objects.iter() {
            let Ok(s2) = obj2.as_stream() else { continue };
            let text = String::from_utf8_lossy(&s2.content);
            if text.contains(" cm /Fm") {
                content.push(text.to_string());
            }
        }
    }
    content.join("\n")
}

/// The Form XObjects of a composed sheet, with their /Resources.
///
/// The XObject POINTS AT the imported resources dictionary: the output holds
/// it once and the pages of a source share it, so the reference is resolved
/// before the dictionary is compared.
fn composed_xobject_resources(pdf: &[u8]) -> Vec<Option<Object>> {
    let doc = Document::load_mem(pdf).expect("the composed PDF must load");
    let mut found = Vec::new();
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype != b"Form" {
            continue;
        }
        let value = stream.dict.get(b"Resources").ok().cloned();
        let resolved = match value {
            Some(Object::Reference(id)) => doc.get_object(id).ok().cloned(),
            other => other,
        };
        found.push(resolved);
    }
    found
}

fn compose_once(input: Vec<u8>) -> Vec<u8> {
    let opts = ComposeOptions {
        sheet_pt: [400.0, 200.0],
        margin_pt: 0.0,
        gap_pt: 0.0,
    };
    compose(&[input], &opts, "compose").expect("compose must succeed").pdf
}

#[test]
fn an_inherited_resource_survives_the_imposition() {
    let pdf = compose_once(page_with_inherited_resources());
    let resources = composed_xobject_resources(&pdf);
    assert_eq!(resources.len(), 1, "the sheet must draw exactly one Form XObject");
    let res = resources[0]
        .clone()
        .expect("the Form XObject must carry the page's effective resources");
    // The inherited font must be there: a page that lost it would render
    // its text with no font at all.
    let fonts = match &res {
        Object::Dictionary(d) => d.get(b"Font").ok().cloned(),
        _ => None,
    };
    let fonts = fonts.expect("the inherited resources must carry the fonts");
    let Object::Dictionary(f) = fonts else {
        panic!("the fonts must be a dictionary");
    };
    assert!(
        f.get(b"F1").is_ok(),
        "the inherited font must survive the imposition: {f:?}"
    );
}

#[test]
fn a_page_own_resources_win_over_the_inherited_ones() {
    // A page that declares /Resources does not inherit the tree's: the two
    // dictionaries here carry the same font name with DIFFERENT faces, so
    // the composed sheet says which one it used. Taking the inherited one
    // would draw the page with the wrong face.
    let pdf = compose_once(page_with_own_and_inherited_resources());
    let doc = Document::load_mem(&pdf).expect("the composed PDF must load");
    let resources = composed_xobject_resources(&pdf);
    assert_eq!(resources.len(), 1, "the sheet must draw exactly one Form XObject");
    let res = resources[0]
        .clone()
        .expect("the Form XObject must carry the page's effective resources");
    let fonts = match &res {
        Object::Dictionary(d) => d.get(b"Font").ok().cloned(),
        _ => None,
    };
    let fonts = fonts.expect("the effective resources must carry the fonts");
    let Object::Dictionary(f) = fonts else {
        panic!("the fonts must be a dictionary");
    };
    let face = f.get(b"F1").expect("the font must be there");
    let face = match face {
        Object::Reference(id) => doc.get_object(*id).ok().cloned(),
        other => Some(other.clone()),
    };
    let face = face.expect("the font must resolve");
    let Object::Dictionary(face) = face else {
        panic!("the font must be a dictionary");
    };
    let base = face.get(b"BaseFont").expect("the font must name its face");
    let Object::Name(base) = base else {
        panic!("the face must be a name");
    };
    assert_eq!(
        base.as_slice(),
        b"Helvetica",
        "the page's own font must win over the inherited one"
    );
}

#[test]
fn the_composed_document_is_valid_and_keeps_the_geometry() {
    let pdf = compose_once(page_with_inherited_resources());
    let doc = Document::load_mem(&pdf).expect("the composed PDF must load");
    let pages = doc.get_pages();
    assert_eq!(pages.len(), 1, "the sheet has one page");
    // Every reference in the output must resolve: an inherited resource
    // that pointed at a source object id would be a broken document.
    for (id, obj) in doc.objects.iter() {
        if let Ok(dict) = obj.as_dict() {
            for (_, value) in dict.iter() {
                if let Object::Reference(r) = value {
                    assert!(
                        doc.objects.contains_key(r),
                        "object {id:?} references {r:?}, which does not exist"
                    );
                }
            }
        }
    }
}

#[test]
fn a_rotated_page_is_placed_rotated() {
    // A page that declares /Rotate 90 is displayed with its sides swapped:
    // the sheet must place it with a rotation matrix, not unrotated.
    //
    // The DIRECTION is the PDF specification's: "/Rotate ... shall be
    // rotated CLOCKWISE". The independent oracle is a real renderer (PDF.js):
    // its own viewport transform for /Rotate 90 is the clockwise turn, and a
    // marker in the page's bottom-left corner appears at the displayed
    // page's top-left. The old formula turned the page the OTHER way and
    // placed it outside its own cell.
    let pdf = compose_once(page_with_geometry(Some(90), None, None));
    let matrix = composed_matrix(&pdf);
    assert!(
        matrix.contains("0 -1 1 0"),
        "a 90 degree page must be placed with the clockwise rotation matrix: {matrix}"
    );
}

#[test]
fn an_inherited_rotation_is_applied() {
    // The rotation is INHERITED: the page declares none, the page tree
    // declares /Rotate 90. A reader turns the page, so the sheet must
    // place it turned — the same matrix an own /Rotate 90 produces.
    let pdf = compose_once(page_with_inherited_rotation());
    let matrix = composed_matrix(&pdf);
    assert!(
        matrix.contains("0 -1 1 0"),
        "a page that inherits a 90 degree rotation must be placed turned: {matrix}"
    );
}

#[test]
fn an_unrotated_page_keeps_the_plain_matrix() {
    let pdf = compose_once(page_with_geometry(None, None, None));
    let matrix = composed_matrix(&pdf);
    assert!(
        matrix.contains("1 0 0 1"),
        "a page without /Rotate keeps the plain matrix: {matrix}"
    );
}

#[test]
fn a_cropped_page_is_imposed_by_its_effective_visible_box() {
    for (crop_box, expected, placement) in [
        ([0, 0, 100, 50], [0.0, 0.0, 100.0, 50.0], "1 0 0 1 0 150"),
        ([-30, 20, 120, 150], [0.0, 20.0, 120.0, 100.0], "1 0 0 1 0 100"),
    ] {
        let pdf = compose_once(page_with_geometry(None, Some(crop_box), None));
        let doc = Document::load_mem(&pdf).expect("load");
        let bbox = doc.objects.values().filter_map(|obj| obj.as_stream().ok())
            .find(|stream| stream.dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Form"))
            .and_then(|stream| stream.dict.get(b"BBox").and_then(Object::as_array).ok())
            .expect("the Form XObject must carry a BBox");
        let bounds = bbox.iter().map(|value| value.as_float_f64().unwrap()).collect::<Vec<_>>();
        assert_eq!(bounds, expected, "the imposed page must use the visible box");
        assert!(composed_matrix(&pdf).contains(placement), "placement must use the same clipping rectangle");
    }
}

#[test]
fn a_crop_box_without_visible_area_cannot_be_imposed() {
    let opts = ComposeOptions { sheet_pt: [400.0, 200.0], margin_pt: 0.0, gap_pt: 0.0 };
    for crop in [[200, 10, 250, 90], [210, 10, 250, 90]] {
        let source = page_with_geometry(None, Some(crop), None);
        let Err(error) = compose(&[source], &opts, "compose") else {
            panic!("a page with no effective visible area must be refused");
        };
        assert_eq!(error.code, "PDF_INVALID");
        assert!(error.message.contains("visible box"));
    }
}

#[test]
fn indirect_inherited_geometry_matches_direct_geometry() {
    fn source(indirect: bool) -> Vec<u8> {
        let bytes = page_with_geometry(Some(90), Some([10, 20, 120, 80]), Some(1.5));
        let mut document = Document::load_mem(&bytes).unwrap();
        let page = document.get_pages()[&1];
        let parent = document.get_dictionary(page).unwrap().get(b"Parent").unwrap().as_reference().unwrap();
        for key in ["MediaBox", "CropBox", "Rotate", "UserUnit"] {
            let value = document.get_dictionary_mut(page).unwrap().remove(key.as_bytes()).unwrap();
            let value = if indirect { Object::Reference(document.add_object(value)) } else { value };
            document.get_dictionary_mut(parent).unwrap().set(key, value);
        }
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    let direct = compose_once(source(false));
    let indirect = compose_once(source(true));
    assert_eq!(composed_matrix(&direct), composed_matrix(&indirect));
    assert!(composed_matrix(&indirect).contains("0 -1.5 1.5 0"));
}

#[test]
fn a_malformed_parent_is_not_treated_as_an_absent_optional_property() {
    let source = page_with_geometry(None, None, None);
    assert!(!compose_once(source.clone()).is_empty());
    let mut document = Document::load_mem(&source).unwrap();
    let page = document.get_pages()[&1];
    let parent = document.get_dictionary(page).unwrap().get(b"Parent").unwrap().as_reference().unwrap();
    document.get_dictionary_mut(parent).unwrap().set("Parent", Object::Integer(1));
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();

    let opts = ComposeOptions { sheet_pt: [500.0, 500.0], margin_pt: 0.0, gap_pt: 0.0 };
    let Err(error) = compose(&[bytes], &opts, "compose") else {
        panic!("malformed page ancestry must be refused");
    };
    assert_eq!(error.code, "PDF_INVALID");
    assert!(error.message.contains("/Parent"));
}

#[test]
fn a_user_unit_scales_the_page() {
    // A page with /UserUnit 2 is physically twice as big as its box says.
    //
    // The scale lives in the PLACEMENT, not in the XObject: the BBox is the
    // page's own box (the XObject carries the page as it is) and the matrix
    // scales it by the /UserUnit. Before the fix the box was scaled and the
    // CONTENT was not: the space was right and the drawing was not.
    let pdf = compose_once(page_with_geometry(None, None, Some(2.0)));
    let doc = Document::load_mem(&pdf).expect("load");
    let mut bbox = None;
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype != b"Form" {
            continue;
        }
        if let Ok(arr) = stream.dict.get(b"BBox").and_then(|b| b.as_array()) {
            bbox = Some(arr.clone());
        }
    }
    let bbox = bbox.expect("the Form XObject must carry a BBox");
    let get = |i: usize| -> f64 {
        match &bbox[i] {
            Object::Integer(v) => *v as f64,
            Object::Real(v) => *v,
            _ => 0.0,
        }
    };
    assert!(
        (get(2) - 200.0).abs() < 1.0 && (get(3) - 100.0).abs() < 1.0,
        "the BBox must be the page's own box: {bbox:?}"
    );
    // The matrix scales it: the page occupies twice the space AND its
    // content is drawn twice as big.
    let matrix = composed_matrix(&pdf);
    let nums: Vec<f64> = matrix
        .split_whitespace()
        .filter_map(|v| v.parse::<f64>().ok())
        .collect();
    assert!(
        nums.len() >= 4 && (nums[0] - 2.0).abs() < 0.01 && (nums[3] - 2.0).abs() < 0.01,
        "the /UserUnit must scale the content: {matrix}"
    );
}
