use std::cell::Cell;
use std::ffi::{OsStr, OsString};

use jpeg_encoder::{ColorType, Encoder};
use lopdf::{
    Dictionary, Document, EncryptionState, EncryptionVersion, Object, ObjectId, Permissions,
    Stream, StringFormat,
};
use yampdf::pdf_service::{inspect, merge, merge_bytes};

const ORDER_KEY: &[u8] = b"MergeOrder";
const POINTS_PER_MM: f64 = 72.0 / 25.4;

#[derive(Clone, Copy)]
struct Geometry {
    width_mm: f64,
    height_mm: f64,
    crop_mm: (f64, f64),
    rotate: i64,
    user_unit: f64,
}

#[derive(Clone, Copy)]
enum ImageEncoding {
    Flate,
    Dct,
}

fn points(mm: f64) -> i64 {
    (mm * POINTS_PER_MM).round() as i64
}

fn set_box(dictionary: &mut Dictionary, key: &[u8], width_mm: f64, height_mm: f64) {
    dictionary.set(
        key,
        Object::Array(vec![
            Object::Integer(0),
            Object::Integer(0),
            Object::Integer(points(width_mm)),
            Object::Integer(points(height_mm)),
        ]),
    );
}

fn set_geometry(dictionary: &mut Dictionary, geometry: Geometry) {
    set_box(
        dictionary,
        b"MediaBox",
        geometry.width_mm,
        geometry.height_mm,
    );
    set_box(
        dictionary,
        b"CropBox",
        geometry.crop_mm.0,
        geometry.crop_mm.1,
    );
    dictionary.set("Rotate", Object::Integer(geometry.rotate));
    dictionary.set("UserUnit", Object::Real(geometry.user_unit));
}

fn image_stream(pixels: &[u8], encoding: ImageEncoding) -> Stream {
    assert_eq!(pixels.len() % 3, 0, "RGB fixtures contain complete pixels");
    let height = pixels.len() as u16 / 3;
    let mut dictionary = Dictionary::new();
    dictionary.set("Type", Object::Name(b"XObject".to_vec()));
    dictionary.set("Subtype", Object::Name(b"Image".to_vec()));
    dictionary.set("Width", Object::Integer(1));
    dictionary.set("Height", Object::Integer(height as i64));
    dictionary.set("ColorSpace", Object::Name(b"DeviceRGB".to_vec()));
    dictionary.set("BitsPerComponent", Object::Integer(8));

    match encoding {
        ImageEncoding::Flate => {
            let mut stream = Stream::new(dictionary, pixels.to_vec());
            stream.compress().expect("compress the Flate fixture");
            stream
        }
        ImageEncoding::Dct => {
            let mut encoded = Vec::new();
            Encoder::new(&mut encoded, 96)
                .encode(pixels, 1, height, ColorType::Rgb)
                .expect("encode the DCT fixture");
            dictionary.set("Filter", Object::Name(b"DCTDecode".to_vec()));
            dictionary.set("Length", Object::Integer(encoded.len() as i64));
            Stream::new(dictionary, encoded)
        }
    }
}

fn source_pdf(
    version: &str,
    page_orders: &[i64],
    inherited: Geometry,
    page_geometry: &[Option<Geometry>],
    image_pixels: &[u8],
    image_encoding: ImageEncoding,
) -> Vec<u8> {
    assert_eq!(page_orders.len(), page_geometry.len());
    let mut document = Document::with_version(version);

    let image_id = document.new_object_id();
    document.objects.insert(
        image_id,
        Object::Stream(image_stream(image_pixels, image_encoding)),
    );

    let pages_id = document.new_object_id();
    let mut page_ids = Vec::new();
    for (page_index, order) in page_orders.iter().enumerate() {
        let content = format!("q 20 0 0 20 10 10 cm /Im{page_index} Do Q\n").into_bytes();
        let content_id = document.new_object_id();
        let mut content_dictionary = Dictionary::new();
        content_dictionary.set("Length", Object::Integer(content.len() as i64));
        document
            .objects
            .insert(content_id, Object::Stream(Stream::new(content_dictionary, content)));

        let page_id = document.new_object_id();
        let mut page = Dictionary::new();
        page.set("Type", Object::Name(b"Page".to_vec()));
        page.set("Parent", Object::Reference(pages_id));
        page.set(ORDER_KEY, Object::Integer(*order));
        page.set("Contents", Object::Reference(content_id));
        if let Some(geometry) = page_geometry[page_index] {
            set_geometry(&mut page, geometry);
        }
        document.objects.insert(page_id, Object::Dictionary(page));
        page_ids.push(page_id);
    }

    let mut xobjects = Dictionary::new();
    for page_index in 0..page_orders.len() {
        xobjects.set(
            format!("Im{page_index}").as_bytes(),
            Object::Reference(image_id),
        );
    }
    let resources = Object::Dictionary(Dictionary::from_iter([(
        "XObject",
        Object::Dictionary(xobjects),
    )]));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set(
        "Kids",
        Object::Array(page_ids.into_iter().map(Object::Reference).collect()),
    );
    pages.set("Count", Object::Integer(page_orders.len() as i64));
    pages.set("Resources", resources);
    set_geometry(&mut pages, inherited);
    document.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = document.new_object_id();
    document.objects.insert(
        catalog_id,
        Object::Dictionary(Dictionary::from_iter([
            ("Type", Object::Name(b"Catalog".to_vec())),
            ("Pages", Object::Reference(pages_id)),
        ])),
    );
    document.trailer.set("Root", Object::Reference(catalog_id));

    let mut bytes = Vec::new();
    document.save_to(&mut bytes).expect("save the PDF fixture");
    bytes
}

fn encrypted_pdf(source: &[u8]) -> Vec<u8> {
    let mut document = Document::load_mem(source).expect("load the PDF to encrypt");
    let file_id = Object::String(vec![0x59; 16], StringFormat::Hexadecimal);
    document.trailer.set(
        "ID",
        Object::Array(vec![file_id.clone(), file_id]),
    );
    let state = EncryptionState::try_from(EncryptionVersion::V1 {
        document: &document,
        owner_password: "merge-owner",
        user_password: "merge-user",
        permissions: Permissions::PRINTABLE,
    })
    .expect("build the encryption state");
    document.encrypt(&state).expect("encrypt the PDF fixture");
    let mut encrypted = Vec::new();
    document
        .save_to(&mut encrypted)
        .expect("save the encrypted PDF fixture");
    encrypted
}

fn pdf_without_page_tree(source: &[u8]) -> Vec<u8> {
    let mut document = Document::load_mem(source).expect("load the PDF to damage");
    document
        .catalog_mut()
        .expect("catalog dictionary")
        .remove(b"Pages");
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).expect("save the damaged PDF");
    bytes
}

fn pdf_with_dangling_reference(source: &[u8]) -> Vec<u8> {
    let mut document = Document::load_mem(source).expect("load the PDF to damage");
    let page_id = *document.get_pages().values().next().expect("one page");
    let page = document
        .get_object_mut(page_id)
        .and_then(Object::as_dict_mut)
        .expect("page dictionary");
    page.set(
        "Resources",
        Object::Dictionary(Dictionary::from_iter([(
            "XObject",
            Object::Dictionary(Dictionary::from_iter([(
                "Missing",
                Object::Reference((99_999, 0)),
            )])),
        )])),
    );
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).expect("save the damaged PDF");
    bytes
}

fn collect_references(object: &Object, references: &mut Vec<ObjectId>) {
    match object {
        Object::Reference(id) => references.push(*id),
        Object::Array(values) => {
            for value in values {
                collect_references(value, references);
            }
        }
        Object::Dictionary(dictionary) => {
            for (_, value) in dictionary.iter() {
                collect_references(value, references);
            }
        }
        Object::Stream(stream) => {
            for (_, value) in stream.dict.iter() {
                collect_references(value, references);
            }
        }
        _ => {}
    }
}

fn assert_all_references_resolve(document: &Document) {
    for (owner, object) in &document.objects {
        let mut references = Vec::new();
        collect_references(object, &mut references);
        for reference in references {
            assert!(
                document.objects.contains_key(&reference),
                "object {owner:?} references missing object {reference:?}"
            );
        }
    }
}

fn page_orders(document: &Document) -> Vec<i64> {
    document
        .get_pages()
        .values()
        .map(|page_id| {
            document
                .get_object(*page_id)
                .and_then(Object::as_dict)
                .and_then(|page| page.get(ORDER_KEY))
                .and_then(Object::as_i64)
                .expect("merged page order")
        })
        .collect()
}

fn page_image_id(document: &Document, page_id: ObjectId) -> ObjectId {
    let resources = document
        .get_object(page_id)
        .and_then(Object::as_dict)
        .and_then(|page| page.get(b"Resources"))
        .and_then(Object::as_dict)
        .expect("page resources");
    let xobjects = resources
        .get(b"XObject")
        .and_then(Object::as_dict)
        .expect("page XObjects");
    xobjects
        .iter()
        .find_map(|(_, value)| value.as_reference().ok())
        .expect("page image reference")
}

fn image_ids(document: &Document) -> Vec<ObjectId> {
    document
        .objects
        .iter()
        .filter_map(|(id, object)| {
            let subtype = object
                .as_stream()
                .ok()?
                .dict
                .get(b"Subtype")
                .ok()?
                .as_name()
                .ok()?;
            (subtype == b"Image").then_some(*id)
        })
        .collect()
}

fn image_filter(document: &Document, id: ObjectId) -> Vec<u8> {
    document
        .get_object(id)
        .and_then(Object::as_stream)
        .and_then(|stream| stream.dict.get(b"Filter"))
        .and_then(Object::as_name)
        .expect("image filter")
        .to_vec()
}

fn mixed_inputs() -> (Vec<u8>, Vec<u8>) {
    let inherited_14 = Geometry {
        width_mm: 100.0,
        height_mm: 50.0,
        crop_mm: (80.0, 30.0),
        rotate: 90,
        user_unit: 2.0,
    };
    let own_second_page = Geometry {
        width_mm: 120.0,
        height_mm: 60.0,
        crop_mm: (100.0, 40.0),
        rotate: 180,
        user_unit: 1.5,
    };
    let inherited_17 = Geometry {
        width_mm: 210.0,
        height_mm: 297.0,
        crop_mm: (200.0, 250.0),
        rotate: 0,
        user_unit: 1.0,
    };
    let flate_pixels = std::iter::repeat([255_u8, 0, 0, 0, 255, 0])
        .take(512)
        .flatten()
        .collect::<Vec<_>>();
    let dct_pixels = [
        12, 34, 56, 78, 90, 102, 114, 126, 138, 150, 162, 174,
    ];

    (
        source_pdf(
            "1.4",
            &[101, 102],
            inherited_14,
            &[None, Some(own_second_page)],
            &flate_pixels,
            ImageEncoding::Flate,
        ),
        source_pdf(
            "1.7",
            &[201],
            inherited_17,
            &[None],
            &dct_pixels,
            ImageEncoding::Dct,
        ),
    )
}

#[test]
fn borrowed_merge_preserves_mixed_graphs_geometry_resources_and_version() {
    let (first, second) = mixed_inputs();
    let mut expected_boxes = inspect(&first, "inspect-first")
        .expect("inspect the first input")
        .boxes_mm;
    expected_boxes.extend(
        inspect(&second, "inspect-second")
            .expect("inspect the second input")
            .boxes_mm,
    );
    let borrowed = merge_bytes(&[first.as_slice(), second.as_slice()], "merge")
        .expect("merge borrowed PDF buffers");
    let path_compatible = merge(&[first, second], "merge").expect("legacy merge");

    assert_eq!(borrowed, path_compatible, "both entries must share one merge path");
    let document = Document::load_mem(&borrowed).expect("load the merged PDF");
    assert_eq!(document.version, "1.7", "the output must keep the highest version");
    assert_eq!(page_orders(&document), vec![101, 102, 201]);
    assert_all_references_resolve(&document);

    let info = inspect(&borrowed, "inspect").expect("inspect merged PDF");
    assert_eq!(info.pages, expected_boxes.len());
    for (actual, expected) in info.boxes_mm.iter().zip(expected_boxes) {
        assert!((actual.0 - expected.0).abs() < 0.001, "width: {actual:?}");
        assert!((actual.1 - expected.1).abs() < 0.001, "height: {actual:?}");
    }

    for page_id in document.get_pages().values().copied() {
        let page = document
            .get_object(page_id)
            .and_then(Object::as_dict)
            .expect("page dictionary");
        for key in [
            b"MediaBox".as_slice(),
            b"CropBox".as_slice(),
            b"Rotate".as_slice(),
            b"UserUnit".as_slice(),
            b"Resources".as_slice(),
        ] {
            assert!(page.get(key).is_ok(), "page must materialize {:?}", key);
        }
        assert!(document.objects.contains_key(&page_image_id(&document, page_id)));
    }

    let ids = image_ids(&document);
    let filters = ids
        .iter()
        .map(|id| image_filter(&document, *id))
        .collect::<Vec<_>>();
    assert_eq!(filters.len(), 2, "one Flate and one DCT image graph must survive");
    assert!(filters.iter().any(|filter| filter == b"FlateDecode"));
    assert!(filters.iter().any(|filter| filter == b"DCTDecode"));
    for id in ids {
        let stream = document
            .get_object(id)
            .and_then(Object::as_stream)
            .expect("image stream");
        match image_filter(&document, id).as_slice() {
            b"FlateDecode" => {
                assert!(stream.decompressed_content().expect("decode Flate image").len() > 1_000);
            }
            b"DCTDecode" => {
                assert!(stream.content.starts_with(&[0xff, 0xd8]));
                let mut decoder = jpeg_decoder::Decoder::new(stream.content.as_slice());
                assert!(!decoder.decode().expect("decode DCT image").is_empty());
            }
            filter => panic!("unexpected image filter {filter:?}"),
        }
    }
}

#[test]
fn equivalent_image_xobjects_deduplicate_but_different_encodings_stay_distinct() {
    let geometry = Geometry {
        width_mm: 50.0,
        height_mm: 50.0,
        crop_mm: (50.0, 50.0),
        rotate: 0,
        user_unit: 1.0,
    };
    let pixels = std::iter::repeat([255_u8, 0, 0, 0, 255, 0])
        .take(512)
        .flatten()
        .collect::<Vec<_>>();
    let first = source_pdf(
        "1.4",
        &[1],
        geometry,
        &[None],
        &pixels,
        ImageEncoding::Flate,
    );
    let duplicate = source_pdf(
        "1.4",
        &[2],
        geometry,
        &[None],
        &pixels,
        ImageEncoding::Flate,
    );
    let distinct_encoding = source_pdf(
        "1.7",
        &[3],
        geometry,
        &[None],
        &pixels,
        ImageEncoding::Dct,
    );

    let merged = merge_bytes(
        &[first.as_slice(), duplicate.as_slice(), distinct_encoding.as_slice()],
        "merge",
    )
    .expect("merge image fixtures");
    let document = Document::load_mem(&merged).expect("load merged image fixtures");
    let page_images = document
        .get_pages()
        .values()
        .map(|page_id| page_image_id(&document, *page_id))
        .collect::<Vec<_>>();

    assert_eq!(image_ids(&document).len(), 2);
    assert_eq!(page_images[0], page_images[1]);
    assert_ne!(page_images[0], page_images[2]);
}

#[test]
fn invalid_binary_inputs_fail_with_indexed_pdf_invalid_diagnostics() {
    let (valid, _) = mixed_inputs();
    let no_pdf = b"not a PDF".to_vec();
    let truncated = b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog".to_vec();
    let encrypted = encrypted_pdf(&valid);
    let dangling = pdf_with_dangling_reference(&valid);
    let missing_page_tree = pdf_without_page_tree(&valid);

    let cases = [
        (Vec::new(), "input 1 is not a PDF (missing %PDF- header)"),
        (no_pdf, "input 1 is not a PDF (missing %PDF- header)"),
        (truncated, "input 1 damaged PDF"),
        (encrypted, "input 1 is encrypted; decrypt first"),
        (dangling, "input 1 damaged PDF"),
        (
            missing_page_tree,
            "input 1 damaged PDF: missing or invalid page tree",
        ),
    ];

    for (invalid, expected) in cases {
        let result = merge_bytes(&[valid.as_slice(), invalid.as_slice()], "merge");
        let error = result.expect_err("an invalid input must not produce a PDF");
        assert_eq!(error.code, "PDF_INVALID");
        assert!(
            error.message.contains(expected),
            "expected {expected:?} in {:?}",
            error.message
        );
    }
}

#[test]
fn no_binary_inputs_fail_as_invalid_input() {
    let inputs: [&[u8]; 0] = [];
    let error = merge_bytes(&inputs, "merge").expect_err("empty merge must fail");
    assert_eq!(error.code, "INVALID_INPUT");
    assert_eq!(error.message, "merge requires at least one input");
}

struct BorrowCount<'a> {
    bytes: &'a [u8],
    calls: Cell<usize>,
}

impl AsRef<[u8]> for BorrowCount<'_> {
    fn as_ref(&self) -> &[u8] {
        self.calls.set(self.calls.get() + 1);
        self.bytes
    }
}

#[test]
fn the_binary_boundary_borrows_each_input_once() {
    let (first, second) = mixed_inputs();
    let inputs = [
        BorrowCount {
            bytes: &first,
            calls: Cell::new(0),
        },
        BorrowCount {
            bytes: &second,
            calls: Cell::new(0),
        },
    ];

    merge_bytes(&inputs, "merge").expect("merge borrowed inputs");
    assert_eq!(inputs[0].calls.get(), 1);
    assert_eq!(inputs[1].calls.get(), 1);
    assert_eq!(first[0..5], *b"%PDF-");
    assert_eq!(second[0..5], *b"%PDF-");
}

struct EnvironmentGuard {
    key: &'static str,
    previous: Option<OsString>,
}

impl EnvironmentGuard {
    fn set(key: &'static str, value: &OsStr) -> Self {
        let previous = std::env::var_os(key);
        std::env::set_var(key, value);
        Self { key, previous }
    }
}

impl Drop for EnvironmentGuard {
    fn drop(&mut self) {
        if let Some(value) = self.previous.take() {
            std::env::set_var(self.key, value);
        } else {
            std::env::remove_var(self.key);
        }
    }
}

#[cfg(unix)]
#[test]
fn merge_bytes_needs_no_usable_temp_directory() {
    let (first, second) = mixed_inputs();
    let impossible = OsStr::new("/proc/yampdf-merge-binary-s1-no-temp");
    let _environment = EnvironmentGuard::set("TMPDIR", impossible);

    let merged = merge_bytes(&[first.as_slice(), second.as_slice()], "merge")
        .expect("an in-memory merge must not consult TMPDIR");
    assert_eq!(inspect(&merged, "inspect").expect("inspect merged").pages, 3);
    assert!(!std::path::Path::new(impossible).exists());
}
