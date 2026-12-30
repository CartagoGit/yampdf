//! The repeated document holds ONE body, not a copy per page.
//!
//! The merge copies every object of every input, so a repeat built with the
//! merge asks for the whole document once per page: a 700 KB document
//! repeated 1000 times writes a 700 MB PDF. The repeated document does not
//! need that — the body is imported once and every page points at it.
//!
//! cargo test --release --test repeat_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, ObjectId, Stream};

use yampdf::pdf_service::{merge, repeat};

/// A one-page PDF whose body is `body_bytes` long: a content stream that
/// carries a comment of that size.
fn page_with_a_body_of(body_bytes: usize) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let mut content = b"% ".to_vec();
    content.extend(std::iter::repeat(b'x').take(body_bytes));
    content.push(b'\n');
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

/// The content stream every page of the repeated document points at.
fn page_contents(pdf: &[u8]) -> Vec<ObjectId> {
    let doc = Document::load_mem(pdf).expect("the repeated PDF must load");
    doc.get_pages()
        .values()
        .map(|id| {
            doc.get_object(*id)
                .ok()
                .and_then(|o| o.as_dict().ok())
                .and_then(|d| d.get(b"Contents").ok())
                .and_then(|c| c.as_reference().ok())
                .expect("every page must have a content stream")
        })
        .collect()
}

#[test]
fn the_repeated_document_holds_one_body() {
    // A 100 KB body, repeated 200 times: a document that held a body per
    // page would be 20 MB. The repeated document must be about the size of
    // the source plus the pages it declares.
    let source = page_with_a_body_of(100 * 1024);
    let pdf = repeat(&source, 200, "repeat").expect("repeat must succeed");
    assert!(
        pdf.len() < source.len() * 3,
        "the repeated document must not hold a body per page: {} bytes for a source of {} bytes",
        pdf.len(),
        source.len()
    );
}

#[test]
fn every_page_shares_the_same_content_stream() {
    let source = page_with_a_body_of(4 * 1024);
    let pdf = repeat(&source, 200, "repeat").expect("repeat must succeed");
    assert!(pdf.windows(7).any(|w| w == b"/ObjStm"), "pack repeated page dictionaries");
    let contents = page_contents(&pdf);
    assert_eq!(contents.len(), 200, "the repeated document must have 200 pages");
    let first = contents[0];
    assert!(
        contents.iter().all(|c| *c == first),
        "every page must point at the SAME content stream: {contents:?}"
    );
}

#[test]
fn the_repeated_document_keeps_the_geometry_and_loads() {
    let source = page_with_a_body_of(4 * 1024);
    let pdf = repeat(&source, 25, "repeat").expect("repeat must succeed");
    let doc = Document::load_mem(&pdf).expect("the repeated PDF must load");
    assert_eq!(doc.get_pages().len(), 25, "the repeated document must have 25 pages");
    for (_num, id) in doc.get_pages() {
        let page = doc.get_object(id).unwrap().as_dict().unwrap();
        let box_ = page.get(b"MediaBox").expect("every page must have a box");
        let Object::Array(box_) = box_ else {
            panic!("the box must be an array");
        };
        assert_eq!(box_.len(), 4, "the box must have four corners");
        assert_eq!(box_[2], Object::Integer(200), "the width must be the source's");
        assert_eq!(box_[3], Object::Integer(100), "the height must be the source's");
    }
    // The page tree counts the pages it declares.
    let root = doc.trailer.get(b"Root").unwrap().as_reference().unwrap();
    let catalog = doc.get_object(root).unwrap();
    let pages_id = catalog.as_dict().unwrap().get(b"Pages").unwrap().as_reference().unwrap();
    let pages = doc.get_object(pages_id).unwrap().as_dict().unwrap();
    assert_eq!(pages.get(b"Count").unwrap(), &Object::Integer(25));
}

#[test]
fn the_repeat_is_far_smaller_than_the_merge_of_the_same_document() {
    // The merge copies every object of every input, so merging the same
    // document twenty times writes twenty bodies. The repeat writes one.
    let source = page_with_a_body_of(100 * 1024);
    let repeated = repeat(&source, 20, "repeat").expect("repeat must succeed");
    let merged = merge(&vec![source.clone(); 20], "merge").expect("merge must succeed");
    assert!(
        repeated.len() * 4 < merged.len(),
        "the repeat must be far smaller than the merge of the same document: {} bytes vs {} bytes",
        repeated.len(),
        merged.len()
    );
}

#[test]
fn a_repeat_of_zero_is_refused() {
    let source = page_with_a_body_of(1024);
    let err = repeat(&source, 0, "repeat").expect_err("a repeat of zero must be refused");
    assert_eq!(err.code, "INVALID_INPUT");
}

/// A document of `pages` pages, each with a content stream that says its
/// own name: page A says A, page B says B. The pages are told apart by
/// what they draw, not by their position.
fn document_with_pages_named(names: &[&str]) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let pages_id = doc.new_object_id();
    let mut kids: Vec<Object> = Vec::new();
    for name in names {
        let content_id = doc.new_object_id();
        let mut content_dict = Dictionary::new();
        let content = format!("BT /F1 24 Tf 20 40 Td ({name}) Tj ET\n");
        content_dict.set("Length", Object::Integer(content.len() as i64));
        doc.objects.insert(content_id, Object::Stream(Stream::new(content_dict, content.into_bytes())));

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
        doc.objects.insert(page_id, Object::Dictionary(page));
        kids.push(Object::Reference(page_id));
    }
    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(kids));
    pages.set("Count", Object::Integer(names.len() as i64));
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.new_object_id();
    doc.objects.insert(
        catalog_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Catalog".to_vec())),
            ("Pages", Object::Reference(pages_id)),
        ])),
    );
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("save");
    out
}

/// What every page of a PDF DRAWS, in the order the pages come: the
/// decompressed content stream of each page. Two pages that draw the same
/// thing have the same entry.
fn what_every_page_draws(pdf: &[u8]) -> Vec<String> {
    let doc = Document::load_mem(pdf).expect("the PDF must load");
    doc.get_pages()
        .values()
        .map(|id| {
            let page = doc.get_object(*id).unwrap().as_dict().unwrap();
            let content_id = page.get(b"Contents").unwrap().as_reference().unwrap();
            let content = doc.get_object(content_id).unwrap().as_stream().unwrap();
            let bytes = content.decompressed_content().expect("the content stream must decode");
            String::from_utf8_lossy(&bytes).to_string()
        })
        .collect()
}

const INHERITED_MEDIA_BOX: [Object; 4] = [
    Object::Real(-12.125),
    Object::Integer(8),
    Object::Real(187.25),
    Object::Real(109.375),
];

/// A one-page document whose page tree declares its geometry, including
/// an indirect MediaBox with a nonzero origin.
fn page_that_inherits_its_geometry() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = b"q 20 40 14 29 re f Q\n";
    content_dict.set("Length", Object::Integer(content.len() as i64));
    doc.objects.insert(content_id, Object::Stream(Stream::new(content_dict, content.to_vec())));

    let pages_id = doc.new_object_id();
    let page_id = doc.new_object_id();
    let mut page = Dictionary::new();
    page.set("Type", Object::Name(b"Page".to_vec()));
    page.set("Parent", Object::Reference(pages_id));
    page.set("Contents", Object::Reference(content_id));
    doc.objects.insert(page_id, Object::Dictionary(page));

    // the page tree carries the geometry the page inherits
    // Leave an unused ID so the box reference changes when it is imported.
    doc.new_object_id();
    let media_id = doc.add_object(Object::Array(INHERITED_MEDIA_BOX.to_vec()));
    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    pages.set("MediaBox", Object::Reference(media_id));
    pages.set(
        "CropBox",
        Object::Array(vec![
            Object::Integer(10),
            Object::Integer(20),
            Object::Integer(110),
            Object::Integer(70),
        ]),
    );
    pages.set("Rotate", Object::Integer(90));
    pages.set("UserUnit", Object::Real(2.0));
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.new_object_id();
    doc.objects.insert(
        catalog_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Catalog".to_vec())),
            ("Pages", Object::Reference(pages_id)),
        ])),
    );
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("save");
    out
}

#[test]
fn the_repeated_document_keeps_the_document_order() {
    // A three-page document repeated twice reads A B C A B C: the source's
    // page sequence once per repetition. It does NOT read A A A B B B,
    // which is what a loop over the pages that duplicates each one in turn
    // produces.
    let source = document_with_pages_named(&["A", "B", "C"]);
    let pdf = repeat(&source, 2, "repeat").expect("repeat must succeed");
    let drawn = what_every_page_draws(&pdf);
    assert_eq!(drawn.len(), 6, "the repeated document must have six pages");
    let source_drawn = what_every_page_draws(&source);
    assert_eq!(source_drawn.len(), 3, "the source must have three pages");
    let mut expected: Vec<String> = Vec::new();
    for _ in 0..2 {
        expected.extend(source_drawn.iter().cloned());
    }
    assert_eq!(
        drawn, expected,
        "the repeated document must read the source's page sequence once per repetition"
    );
    // the order is the ORDER, not merely the same multiset
    assert!(drawn[0].contains("(A)"), "the first page must draw A: {drawn:?}");
    assert!(drawn[1].contains("(B)"), "the second page must draw B: {drawn:?}");
    assert!(drawn[2].contains("(C)"), "the third page must draw C: {drawn:?}");
    assert!(drawn[3].contains("(A)"), "the fourth page must draw A: {drawn:?}");
    assert!(drawn[4].contains("(B)"), "the fifth page must draw B: {drawn:?}");
    assert!(drawn[5].contains("(C)"), "the sixth page must draw C: {drawn:?}");
}

#[test]
fn the_repeated_page_carries_what_the_page_inherits() {
    // The repeated document has a FLAT page tree: the page it writes has
    // no ancestor left to inherit from. Each copy must carry the geometry.
    let source = page_that_inherits_its_geometry();
    let pdf = repeat(&source, 3, "repeat").expect("repeat must succeed");
    let doc = Document::load_mem(&pdf).expect("the repeated PDF must load");
    let pages = doc.get_pages();
    assert_eq!(pages.len(), 3, "the repeated document must have three pages");
    for (_num, id) in pages {
        let page = doc.get_object(id).unwrap().as_dict().unwrap();
        let media_id = page.get(b"MediaBox").unwrap().as_reference().unwrap();
        let media = doc.get_object(media_id).unwrap().as_array().unwrap();
        assert_eq!(media.as_slice(), &INHERITED_MEDIA_BOX);
        let crop = page.get(b"CropBox").expect("the repeated page must carry the CropBox");
        let Object::Array(crop) = crop else { panic!("the CropBox must be an array") };
        assert_eq!(crop.len(), 4, "the CropBox must have four corners");
        assert_eq!(crop[0], Object::Integer(10), "the CropBox must be the inherited one");
        assert_eq!(crop[3], Object::Integer(70), "the CropBox must be the inherited one");
        assert_eq!(
            page.get(b"Rotate").expect("the repeated page must carry the Rotate"),
            &Object::Integer(90),
            "the Rotate must be the inherited one"
        );
        assert_eq!(
            page.get(b"UserUnit").expect("the repeated page must carry the UserUnit"),
            &Object::Real(2.0),
            "the UserUnit must be the inherited one"
        );
    }
}

#[test]
fn a_page_without_a_media_box_is_refused() {
    let mut source = Document::load_mem(&page_with_a_body_of(16)).unwrap();
    let page_id = source.get_pages()[&1];
    source.get_dictionary_mut(page_id).unwrap().remove(b"MediaBox");
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();

    let error = repeat(&bytes, 2, "repeat").unwrap_err();
    assert_eq!(error.code, "PDF_INVALID");
    assert!(error.message.contains("MediaBox"));
}

#[test]
fn a_repeat_that_asks_for_too_many_pages_is_refused() {
    // The bound is on the TOTAL number of pages: three pages repeated
    // 40 000 times is 120 000 pages, which is more than the bound allows
    // even though the count alone is under it.
    let source = document_with_pages_named(&["A", "B", "C"]);
    let err = repeat(&source, 40_000, "repeat").expect_err("the repeat must be refused");
    assert_eq!(err.code, "INVALID_INPUT", "the refusal must be INVALID_INPUT");
    assert!(
        err.message.contains("120000"),
        "the message must name the total number of pages: {}",
        err.message
    );
    // a repeat that fits is not refused
    let ok = repeat(&source, 33_333, "repeat").expect("a repeat that fits must succeed");
    assert_eq!(
        Document::load_mem(&ok).unwrap().get_pages().len(),
        99_999,
        "the repeated document must have 99 999 pages"
    );
}
