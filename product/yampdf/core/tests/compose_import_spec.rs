//! Compose import — a source object is copied ONCE, and every reference in
//! the composed document resolves.
//!
//! Compose used to copy the WHOLE source document once per page: the output
//! grew with pages × objects, and the references the page's resources carry
//! kept pointing at the SOURCE ids — which the output does not have. The
//! second fault only shows when the source's ids do not coincide with the
//! output's, which is the normal case for a real PDF.
//!
//! cargo test --release --test compose_import_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, ObjectId, Stream};
use yampdf::compose_service::{compose, ComposeOptions};

/// A PDF whose objects carry ids the output will NOT reuse.
///
/// The ids start at 40: the output numbers its own objects from 1, so a
/// reference the composition forgot to remap points at an object the output
/// does not have.
fn source_with_explicit_ids(pages: usize) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let mut next: u32 = 40;

    let font_id: ObjectId = (next, 0);
    next += 1;
    let mut font_dict = Dictionary::new();
    font_dict.set("Type", Object::Name(b"Font".to_vec()));
    font_dict.set("Subtype", Object::Name(b"Type1".to_vec()));
    font_dict.set("BaseFont", Object::Name(b"Helvetica".to_vec()));
    doc.objects.insert(font_id, Object::Dictionary(font_dict));

    let mut res = Dictionary::new();
    res.set(
        "Font",
        Object::Dictionary(Dictionary::from_iter(vec![(
            "F1",
            Object::Reference(font_id),
        )])),
    );

    let pages_id: ObjectId = (next, 0);
    next += 1;
    let mut kids = Vec::new();
    for i in 0..pages {
        let content_id: ObjectId = (next, 0);
        next += 1;
        let mut content_dict = Dictionary::new();
        let content = format!("BT /F1 12 Tf 20 30 Td (Page {i}) Tj ET\n").into_bytes();
        content_dict.set("Length", Object::Integer(content.len() as i64));
        doc.objects.insert(content_id, Object::Stream(Stream::new(content_dict, content)));

        let page_id: ObjectId = (next, 0);
        next += 1;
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
        doc.objects.insert(page_id, Object::Dictionary(page));
        kids.push(Object::Reference(page_id));
    }

    // The resources live on the page tree: every page inherits them.
    let mut pages_dict = Dictionary::new();
    pages_dict.set("Type", Object::Name(b"Pages".to_vec()));
    pages_dict.set("Kids", Object::Array(kids));
    pages_dict.set("Count", Object::Integer(pages as i64));
    pages_dict.set("Resources", Object::Dictionary(res));
    doc.objects.insert(pages_id, Object::Dictionary(pages_dict));

    let catalog_id: ObjectId = (next, 0);
    let mut catalog = Dictionary::new();
    catalog.set("Type", Object::Name(b"Catalog".to_vec()));
    catalog.set("Pages", Object::Reference(pages_id));
    doc.objects.insert(catalog_id, Object::Dictionary(catalog));
    doc.trailer.set("Root", Object::Reference(catalog_id));
    doc.max_id = next;

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("save");
    out
}

/// A PDF whose /Resources name a font that does not exist.
fn source_with_a_missing_resource() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let mut res = Dictionary::new();
    res.set(
        "Font",
        Object::Dictionary(Dictionary::from_iter(vec![(
            "F1",
            Object::Reference((999u32, 0u16)),
        )])),
    );

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"BT /F1 12 Tf 20 30 Td (Gone) Tj ET\n".to_vec();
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
    page.set("Resources", Object::Dictionary(res));
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.new_object_id();
    let mut catalog = Dictionary::new();
    catalog.set("Type", Object::Name(b"Catalog".to_vec()));
    catalog.set("Pages", Object::Reference(pages_id));
    doc.objects.insert(catalog_id, Object::Dictionary(catalog));
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("save");
    out
}

/// Every reference of the document, with the object that carries it.
fn references(doc: &Document) -> Vec<(ObjectId, ObjectId)> {
    let mut found = Vec::new();
    for (id, obj) in doc.objects.iter() {
        let mut refs = Vec::new();
        collect(obj, &mut refs);
        for r in refs {
            found.push((*id, r));
        }
    }
    found
}

fn collect(obj: &Object, out: &mut Vec<ObjectId>) {
    match obj {
        Object::Reference(id) => out.push(*id),
        Object::Array(items) => {
            for item in items.iter() {
                collect(item, out);
            }
        }
        Object::Dictionary(dict) => {
            for (_, value) in dict.iter() {
                collect(value, out);
            }
        }
        Object::Stream(stream) => {
            for (_, value) in stream.dict.iter() {
                collect(value, out);
            }
        }
        _ => {}
    }
}

/// How many objects of the document are fonts.
fn font_count(doc: &Document) -> usize {
    let mut n = 0;
    for (_id, obj) in doc.objects.iter() {
        let Ok(dict) = obj.as_dict() else { continue };
        let Ok(kind) = dict.get(b"Type").and_then(|o| o.as_name()) else {
            continue;
        };
        if kind == b"Font" {
            n += 1;
        }
    }
    n
}

fn compose_once(input: Vec<u8>, sheet: [f64; 2]) -> Vec<u8> {
    let opts = ComposeOptions { sheet_pt: sheet, margin_pt: 0.0, gap_pt: 0.0 };
    compose(&[input], &opts, "compose").expect("compose must succeed").pdf
}

#[test]
fn indirect_contents_array_preserves_the_direct_array_operator_order() {
    fn source(indirect: bool) -> Vec<u8> {
        let mut document = Document::load_mem(&source_with_explicit_ids(1)).unwrap();
        let page_id = document.get_pages()[&1];
        let first = document.get_page_contents(page_id)[0];
        let second = document.add_object(Stream::new(
            Dictionary::new(),
            b"BT /F1 12 Tf 20 50 Td (Second content) Tj ET".to_vec(),
        ));
        let array = Object::Array(vec![Object::Reference(first), Object::Reference(second)]);
        let contents = if indirect {
            Object::Reference(document.add_object(array))
        } else {
            array
        };
        document.get_dictionary_mut(page_id).unwrap().set("Contents", contents);
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    fn form_content(input: Vec<u8>) -> Vec<u8> {
        let output = Document::load_mem(&compose_once(input, [2000.0, 1000.0])).unwrap();
        output.objects.values().find_map(|object| {
            let stream = object.as_stream().ok()?;
            (stream.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Form")
                .then(|| stream.content.clone())
        }).unwrap()
    }

    let direct = form_content(source(false));
    let indirect = form_content(source(true));
    assert_eq!(indirect, direct);
    let operators = String::from_utf8(indirect).unwrap();
    assert!(operators.find("(Page 0)").unwrap() < operators.find("(Second content)").unwrap());
}

#[test]
fn every_reference_of_the_composed_document_resolves() {
    // The source's ids (40 and up) are not the output's ids (1 and up): a
    // reference the composition forgot to remap would dangle, and the
    // composed document would be broken.
    let pdf = compose_once(source_with_explicit_ids(1), [2000.0, 1000.0]);
    let doc = Document::load_mem(&pdf).expect("the composed PDF must load");
    for (from, to) in references(&doc) {
        assert!(
            doc.objects.contains_key(&to),
            "object {from:?} references {to:?}, which does not exist in the output"
        );
    }
}

#[test]
fn the_font_of_the_page_is_the_font_of_the_output() {
    // The inherited font must be REACHABLE from the Form XObject: the
    // resources point at the output's copy of it, not at the source's.
    let pdf = compose_once(source_with_explicit_ids(1), [2000.0, 1000.0]);
    let doc = Document::load_mem(&pdf).expect("the composed PDF must load");
    let mut font_ids = Vec::new();
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype != b"Form" {
            continue;
        }
        let Ok(Object::Reference(res_id)) = stream.dict.get(b"Resources") else {
            panic!("the Form XObject must point at the imported resources");
        };
        let res = doc.get_object(*res_id).expect("the resources must resolve");
        let res = res.as_dict().expect("the resources must be a dictionary");
        let fonts = res.get(b"Font").expect("the resources must carry the fonts");
        let fonts = fonts.as_dict().expect("the fonts must be a dictionary");
        let Object::Reference(font_id) = fonts.get(b"F1").expect("the font must be there") else {
            panic!("the font must be a reference");
        };
        font_ids.push(*font_id);
    }
    assert_eq!(font_ids.len(), 1, "the sheet must draw exactly one Form XObject");
    let font = doc.get_object(font_ids[0]).expect("the font must resolve");
    let font = font.as_dict().expect("the font must be a dictionary");
    assert_eq!(
        font.get(b"BaseFont").ok().and_then(|o| o.as_name().ok()),
        Some(&b"Helvetica"[..]),
        "the imposed page must keep its own font"
    );
}

#[test]
fn a_font_shared_by_ten_pages_is_copied_once() {
    // Ten pages share one font: the output must hold ONE copy of it, not
    // one per page.
    let pdf = compose_once(source_with_explicit_ids(10), [2000.0, 1000.0]);
    let doc = Document::load_mem(&pdf).expect("the composed PDF must load");
    assert_eq!(
        font_count(&doc),
        1,
        "the shared font must be copied once, not once per page"
    );
}

#[test]
fn the_output_does_not_grow_with_the_number_of_pages() {
    // The output grows with the objects the pages USE, not with the number
    // of pages: ten pages of one source must not copy the source ten times.
    let one = compose_once(source_with_explicit_ids(1), [2000.0, 1000.0]);
    let ten = compose_once(source_with_explicit_ids(10), [2000.0, 1000.0]);
    let one = Document::load_mem(&one).expect("the composed PDF must load");
    let ten = Document::load_mem(&ten).expect("the composed PDF must load");
    let growth = ten.objects.len() as i64 - one.objects.len() as i64;
    assert!(
        growth <= 10,
        "ten pages must not multiply the output: it grew by {growth} objects"
    );
}

#[test]
fn a_broken_resource_is_refused_with_a_stable_diagnostic() {
    // A page whose /Resources name a font that does not exist is a broken
    // source: the composition is REFUSED with the stable code, not written
    // as a document with a dangling reference.
    let opts = ComposeOptions { sheet_pt: [2000.0, 1000.0], margin_pt: 0.0, gap_pt: 0.0 };
    let Err(err) = compose(&[source_with_a_missing_resource()], &opts, "compose") else {
        panic!("a broken resource must be refused");
    };
    assert_eq!(err.code, "PDF_INVALID");
    assert!(
        err.message.contains("does not exist"),
        "the diagnostic must say what is wrong: {err:?}"
    );
}
