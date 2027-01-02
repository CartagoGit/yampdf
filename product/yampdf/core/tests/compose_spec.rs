//! Compose correctness — the imposition path must not corrupt the content.
//!
//! A composed page becomes a Form XObject whose /Contents is the source
//! page's content stream. If the source stream is COMPRESSED (FlateDecode),
//! the raw bytes must NOT be copied into a stream that declares no filter:
//! the result is a PDF whose page renders as garbage (or nothing at all).
//! The content must be DECOMPRESSED, and a stream that cannot be decoded
//! must be an error, never a silent empty page.
//!
//! cargo test --release --test compose_spec -- --test-threads=1
use lopdf::{Dictionary, Document, Object, Stream};
use serde_json::json;
use yampdf::compose_service::{compose, sheet_to_pt, ComposeOptions};
use yampdf::pdf_service::inspect;

/// Real content-stream operators, long enough that Flate compression
/// actually shrinks them (lopdf only compresses when it wins).
fn ops() -> Vec<u8> {
    let mut v = Vec::new();
    for i in 0..200 {
        v.extend_from_slice(
            format!("BT /F1 12 Tf 20 {} Td (Composed line {i}) Tj ET\n", 30 + i).as_bytes(),
        );
    }
    v
}

/// A one-page PDF whose content stream is Flate-compressed.
fn compressed_page() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let font_id = doc.new_object_id();
    let mut font_dict = Dictionary::new();
    font_dict.set("Type", Object::Name(b"Font".to_vec()));
    font_dict.set("Subtype", Object::Name(b"Type1".to_vec()));
    font_dict.set("BaseFont", Object::Name(b"Helvetica".to_vec()));
    doc.objects.insert(font_id, Object::Dictionary(font_dict));

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = ops();
    content_dict.set("Length", Object::Integer(content.len() as i64));
    let mut stream = Stream::new(content_dict, content);
    stream.compress().expect("the fixture must compress");
    assert!(
        stream.dict.get(b"Filter").is_ok(),
        "the fixture must really be compressed"
    );
    doc.objects.insert(content_id, Object::Stream(stream));

    let mut resources = Dictionary::new();
    resources.set(
        "Font",
        Object::Dictionary(Dictionary::from_iter(vec![(
            "F1",
            Object::Reference(font_id),
        )])),
    );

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
    page.set("Resources", Object::Dictionary(resources));
    doc.objects.insert(page_id, Object::Dictionary(page));

    doc.objects.insert(
        pages_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Pages".to_vec())),
            (
                "Kids",
                Object::Array(vec![Object::Reference(page_id)]),
            ),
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

/// The XObjects a composed sheet draws, with their decoded content.
fn composed_xobject_contents(pdf: &[u8]) -> Vec<Vec<u8>> {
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
        // The XObject's content must be readable as content-stream
        // operators — that is the whole point of the fix.
        found.push(stream.decompressed_content().unwrap_or_else(|_| stream.content.clone()));
    }
    found
}

fn compose_once(input: Vec<u8>) -> Vec<u8> {
    let opts = ComposeOptions {
        sheet_pt: [400.0, 200.0],
        margin_pt: 0.0,
        gap_pt: 0.0,
    };
    let result = compose(&[input], &opts, "compose").expect("compose must succeed");
    result.pdf
}

#[test]
fn compose_keeps_compressed_page_content_readable() {
    let pdf = compose_once(compressed_page());

    let info = inspect(&pdf, "inspect").expect("the composed PDF must be readable");
    assert_eq!(info.pages, 1);

    let xobjects = composed_xobject_contents(&pdf);
    assert_eq!(xobjects.len(), 1, "the sheet must draw exactly one Form XObject");
    let content = &xobjects[0];
    assert!(
        content.windows(3).any(|w| w == b"Tj "),
        "the composed XObject must contain the source operators, not compressed bytes: {:?}",
        String::from_utf8_lossy(&content[..content.len().min(40)])
    );
    assert!(
        content.windows(8).any(|w| w == b"Composed"),
        "the composed XObject must carry the source text"
    );
}

#[test]
fn compose_output_has_no_undecodable_stream() {
    // Every stream in the composed document must be self-consistent: either
    // it declares the filter that explains its bytes, or its bytes are the
    // plain content. A stream carrying zlib bytes while declaring no filter
    // is exactly the corruption this guards.
    let pdf = compose_once(compressed_page());
    let doc = Document::load_mem(&pdf).expect("load");
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        assert!(
            stream.decompressed_content().is_ok(),
            "a stream in the composed PDF cannot be decoded: its bytes and its filter disagree"
        );
        if stream.dict.get(b"Filter").is_ok() {
            continue;
        }
        let c = &stream.content;
        let zlib = c.len() >= 2 && c[0] == 0x78 && matches!(c[1], 0x01 | 0x5E | 0x9C | 0xDA);
        assert!(
            !zlib,
            "a stream in the composed PDF carries compressed bytes but declares no /Filter"
        );
    }
}

/// A content stream whose filter cannot be decoded. Compose must fail
/// loudly — a silently blank page is a corruption the caller cannot see.
fn corrupt_page() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let garbage = b"opaque bytes".to_vec();
    content_dict.set("Length", Object::Integer(garbage.len() as i64));
    content_dict.set("Filter", Object::Name(b"NoSuchDecode".to_vec()));
    doc.objects.insert(content_id, Object::Stream(Stream::new(content_dict, garbage)));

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

#[test]
fn compose_reports_an_undecodable_content_stream() {
    let opts = ComposeOptions {
        sheet_pt: [400.0, 200.0],
        margin_pt: 0.0,
        gap_pt: 0.0,
    };
    let err = match compose(&[corrupt_page()], &opts, "compose") {
        Ok(_) => panic!("an undecodable content stream must fail loudly"),
        Err(e) => e,
    };
    assert_eq!(err.code, "PDF_INVALID");
    assert!(
        err.message.contains("cannot be decoded"),
        "the error must name the cause: {}",
        err.message
    );
}

/// A page whose /Contents is an array holding a member that is NOT a content
/// stream (null, a number, a dictionary). Skipping that member would compose
/// a PARTIAL or blank page and hide the broken source from the caller, so the
/// whole array must be refused.
fn malformed_contents_array_page() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    let content = ops();
    content_dict.set("Length", Object::Integer(content.len() as i64));
    doc.objects.insert(
        content_id,
        Object::Stream(Stream::new(content_dict, content)),
    );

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
    // One good stream reference and one member that is not a stream.
    page.set(
        "Contents",
        Object::Array(vec![
            Object::Reference(content_id),
            Object::Null,
        ]),
    );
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

#[test]
fn compose_rejects_a_contents_array_with_a_non_stream_member() {
    let opts = ComposeOptions {
        sheet_pt: [400.0, 200.0],
        margin_pt: 0.0,
        gap_pt: 0.0,
    };
    let err = match compose(&[malformed_contents_array_page()], &opts, "compose") {
        Ok(_) => panic!("a /Contents array with a non-stream member must fail loudly"),
        Err(e) => e,
    };
    assert_eq!(err.code, "PDF_INVALID");
    assert!(
        err.message.contains("not a content stream"),
        "the error must name the cause: {}",
        err.message
    );
}

#[test]
fn sheet_conversion_preserves_named_and_equivalent_unit_dimensions() {
    let named = sheet_to_pt(&json!("A4")).unwrap();
    let explicit = sheet_to_pt(&json!(["21cm", "297mm"])).unwrap();
    assert_eq!(named, explicit);
    let inch = sheet_to_pt(&json!(["1in", "72pt"])).unwrap();
    assert!((inch[0] - inch[1]).abs() < 1e-9);
    assert_eq!(sheet_to_pt(&json!([".5mm", "1.mm"])).unwrap(), sheet_to_pt(&json!(["0.5mm", "1mm"])).unwrap());

    let point_overflow = format!("1{}mm", "0".repeat(308));
    for sheet in [json!(["100mm", "0mm"]), json!([point_overflow, "100mm"]), json!("css")] {
        assert_eq!(sheet_to_pt(&sheet).unwrap_err().code, "INVALID_INPUT");
    }
}

#[test]
fn compose_rejects_invalid_numeric_geometry_before_reading_pdf_content() {
    for (sheet_pt, margin_pt, gap_pt) in [
        ([0.0, 100.0], 0.0, 0.0),
        ([100.0, f64::NAN], 0.0, 0.0),
        ([f64::INFINITY, 100.0], 0.0, 0.0),
        ([100.0, 100.0], f64::INFINITY, 0.0),
        ([100.0, 100.0], 0.0, f64::NAN),
    ] {
        let options = ComposeOptions { sheet_pt, margin_pt, gap_pt };
        let error = compose(&[b"invalid PDF".to_vec()], &options, "compose").err().unwrap();
        assert_eq!(error.code, "INVALID_INPUT");
    }
    let options = ComposeOptions { sheet_pt: sheet_to_pt(&json!("A4")).unwrap(), margin_pt: 0.0, gap_pt: 0.0 };
    assert_eq!(compose(&[compressed_page()], &options, "compose").unwrap().sheets, 1);
}
