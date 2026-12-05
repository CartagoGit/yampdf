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
