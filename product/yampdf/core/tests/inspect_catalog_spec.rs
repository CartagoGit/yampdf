use lopdf::{Dictionary, Document, Object, StringFormat};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use yampdf::pdf_service::{inspect, inspect_catalog};
use yampdf::transport::worker_service::handle;

const EMBEDDED_CATALOG_PAYLOAD: &str = "embedded catalog content should stay in the PDF";

fn catalog_pdf() -> Vec<u8> {
    use lopdf::{dictionary, Stream};

    let mut doc = Document::with_version("1.7");
    let field_name = doc.add_object(Object::string_literal("customer.name"));
    let child_name = doc.add_object(Object::string_literal("customer.address"));
    let child = doc.add_object(dictionary! { "T" => child_name });
    let kids = doc.add_object(Object::Array(vec![Object::Reference(child)]));
    let field = doc.add_object(dictionary! { "T" => field_name, "Kids" => kids });
    let fields = doc.add_object(Object::Array(vec![Object::Reference(field)]));
    let acroform = doc.add_object(dictionary! { "Fields" => fields });
    let pages = doc.new_object_id();
    let page = doc.add_object(dictionary! {
        "Type" => "Page", "Parent" => pages, "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
    });
    let second_page = doc.add_object(dictionary! {
        "Type" => "Page", "Parent" => pages, "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
    });
    doc.objects.insert(pages, dictionary! {
        "Type" => "Pages", "Kids" => vec![Object::Reference(page), Object::Reference(second_page)], "Count" => 2,
    }.into());

    let front_label = doc.add_object(dictionary! { "P" => Object::string_literal("Front-") });
    let body_label = doc.add_object(dictionary! { "P" => Object::string_literal("Body-") });
    let ranges = doc.add_object(Object::Array(vec![
        0.into(), Object::Reference(front_label), 1.into(), Object::Reference(body_label),
    ]));
    let labels_leaf = doc.add_object(dictionary! { "Nums" => ranges, "Limits" => vec![0.into(), 1.into()] });
    let label_kids = doc.add_object(Object::Array(vec![Object::Reference(labels_leaf)]));
    let labels = doc.add_object(dictionary! { "Kids" => label_kids });

    let target = Object::string_literal("named target");
    let target_page = doc.add_object(Object::Array(vec![Object::Reference(second_page), Object::Name(b"Fit".to_vec())]));
    let target_dict = doc.add_object(dictionary! { "D" => target_page });
    let destinations = doc.add_object(dictionary! {
        "Names" => vec![target.clone(), Object::Reference(target_dict)],
        "Limits" => vec![target.clone(), target.clone()],
    });
    let destination_tree = doc.add_object(dictionary! { "Kids" => vec![Object::Reference(destinations)] });

    let child = doc.add_object(dictionary! { "Title" => Object::string_literal("Nested"), "Dest" => target });
    let second = doc.add_object(dictionary! { "Title" => Object::string_literal("Second"), "First" => child });
    let first = doc.add_object(dictionary! {
        "Title" => Object::string_literal("First"),
        "Dest" => vec![Object::Reference(page), Object::Name(b"Fit".to_vec())],
        "Next" => second,
    });
    let outlines = doc.add_object(dictionary! { "First" => first });

    let data = doc.add_object(Stream::new(dictionary! { "Type" => "EmbeddedFile" }, EMBEDDED_CATALOG_PAYLOAD.as_bytes().to_vec()));
    let file = Object::string_literal("report.txt");
    let filespec = doc.add_object(dictionary! { "Type" => "Filespec", "F" => file.clone(), "EF" => dictionary! { "F" => data } });
    let attachment_pairs = doc.add_object(Object::Array(vec![file.clone(), Object::Reference(filespec)]));
    let attachment_leaf = doc.add_object(dictionary! { "Names" => attachment_pairs, "Limits" => vec![file.clone(), file] });
    let attachment_tree = doc.add_object(dictionary! { "Kids" => vec![Object::Reference(attachment_leaf)] });
    let names = doc.add_object(dictionary! { "EmbeddedFiles" => attachment_tree, "Dests" => destination_tree });

    let catalog = doc.add_object(dictionary! {
        "Type" => "Catalog", "Pages" => pages, "AcroForm" => acroform,
        "PageLabels" => labels, "Outlines" => outlines, "Names" => names,
    });
    let info = doc.add_object(dictionary! { "Title" => Object::string_literal("short title") });
    doc.trailer.set("Root", Object::Reference(catalog));
    doc.trailer.set("Info", Object::Reference(info));
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).expect("synthetic catalog PDF saves");
    bytes
}

#[test]
fn inspect_catalog_is_absent_by_default_and_bounded_opt_in_is_deterministic() {
	let bytes = catalog_pdf();
	assert_eq!(inspect(&bytes, "inspect").expect("default inspect").pages, 2);
	let catalog = inspect_catalog(&bytes, "inspect").expect("catalog inspect").catalog;
	assert_eq!(catalog.metadata.get("Title").map(String::as_str), Some("short title"));
	assert_eq!(catalog.form_names, vec!["customer.name", "customer.address"]);
	assert!(!catalog.form_names_truncated);
	assert_eq!(catalog.page_labels, vec!["0:Front-", "1:Body-"]);
	assert_eq!(catalog.bookmarks, vec![("First".to_owned(), Some(1)), ("Second".to_owned(), None), ("Nested".to_owned(), Some(2))]);
	assert_eq!(catalog.attachments, vec!["report.txt"]);

	fn worker_payload(request: Value) -> Value {
		let frame = handle(&request.to_string(), None);
		let header_len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
		let header: Value = serde_json::from_slice(&frame[4..4 + header_len]).unwrap();
		assert_eq!(header["ok"], true);
		let payload_len = header["payloadLength"].as_u64().unwrap() as usize;
		serde_json::from_slice(&frame[4 + header_len..4 + header_len + payload_len]).unwrap()
	}
	let default_shape = worker_payload(json!({"contractVersion": 0, "operation": "inspect", "bytesBase64": STANDARD.encode(&bytes)}));
	assert!(default_shape.get("catalog").is_none(), "catalog is opt-in");
	let catalog_shape = worker_payload(json!({"contractVersion": 0, "operation": "inspect", "includeCatalog": true, "bytesBase64": STANDARD.encode(&bytes)}));
	assert_eq!(catalog_shape["catalog"]["attachments"], json!(["report.txt"]));
    assert!(!catalog_shape.to_string().contains(EMBEDDED_CATALOG_PAYLOAD));
	for invalid in [
		json!({"contractVersion": 0, "operation": "split", "includeCatalog": true, "inputs": [], "ranges": ["1-1"]}),
		json!({"contractVersion": 0, "operation": "inspect", "includeCatalog": "yes", "bytesBase64": STANDARD.encode(&bytes)}),
	] {
		let frame = handle(&invalid.to_string(), None);
		let header_len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
		let header: Value = serde_json::from_slice(&frame[4..4 + header_len]).unwrap();
		assert_eq!(header["code"], "INVALID_INPUT");
	}
}

#[test]
fn inspect_catalog_metadata_is_bounded_and_decodes_unicode() {
	let mut doc = Document::with_version("1.7");
	let info = doc.new_object_id();
	let mut dictionary = Dictionary::new();
	dictionary.set("Title", Object::String(vec![0xfe, 0xff, 0x00, 0x55, 0x00, 0x6e, 0x00, 0x69, 0x00, 0x63, 0x00, 0x6f, 0x00, 0x64, 0x00, 0x65], StringFormat::Literal));
	for index in 0..80 {
		dictionary.set(format!("K{index:02}"), Object::string_literal("entry"));
	}
	let oversized_key = "é".repeat(2050);
	dictionary.set(oversized_key.as_bytes().to_vec(), Object::string_literal("oversized key"));
	doc.objects.insert(info, Object::Dictionary(dictionary));
	doc.trailer.set("Info", Object::Reference(info));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("metadata fixture saves");
	let result = inspect_catalog(&bytes, "inspect").expect("catalog inspect");
	assert!(result.catalog.metadata.len() <= 64);
	assert!(result.catalog.metadata.iter().all(|(key, value)| key.len() <= 4096 && value.len() <= 4096));
	assert!(!result.catalog.metadata.keys().any(|key| key.contains('é')));
	assert_eq!(result.catalog.metadata.get("Title").map(String::as_str), Some("Unicode"));
}

#[test]
fn inspect_catalog_form_graph_caps_examined_entries() {
	let mut doc = Document::with_version("1.7");
	let pages = doc.new_object_id();
	doc.objects.insert(pages, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Pages".to_vec())),
		("Kids", Object::Array(vec![])),
		("Count", Object::Integer(0)),
	])));
	let unreachable = doc.add_object(lopdf::dictionary! { "T" => Object::string_literal("after-cap") });
	let mut fields = vec![Object::Null; 256];
	fields.push(Object::Reference(unreachable));
	let field_array = doc.new_object_id();
	doc.objects.insert(field_array, Object::Array(fields));
	let acroform = doc.new_object_id();
	doc.objects.insert(acroform, Object::Dictionary(Dictionary::from_iter([("Fields", Object::Reference(field_array))])));
	let catalog = doc.new_object_id();
	doc.objects.insert(catalog, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Catalog".to_vec())),
		("Pages", Object::Reference(pages)),
		("AcroForm", Object::Reference(acroform)),
	])));
	doc.trailer.set("Root", Object::Reference(catalog));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("bounded graph fixture saves");
	let result = inspect_catalog(&bytes, "inspect").expect("catalog inspect");
	assert!(result.catalog.form_names.len() <= 64);
	assert!(result.catalog.form_names_truncated);
	assert!(result.catalog.form_names.is_empty(), "a valid reference after the entry cap must not bypass it");
}

#[test]
fn inspect_catalog_reaches_small_cycle_without_unbounded_walk() {
	let mut doc = Document::with_version("1.7");
	let field = doc.new_object_id();
	doc.objects.insert(field, Object::Dictionary(Dictionary::from_iter([
		("T", Object::string_literal("cycle")),
		("Kids", Object::Array(vec![Object::Reference(field)])),
	])));
	let fields = doc.new_object_id();
	doc.objects.insert(fields, Object::Array(vec![Object::Reference(field)]));
	let acroform = doc.new_object_id();
	doc.objects.insert(acroform, Object::Dictionary(Dictionary::from_iter([("Fields", Object::Reference(fields))])));
	let catalog = doc.new_object_id();
	doc.objects.insert(catalog, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Catalog".to_vec())),
		("AcroForm", Object::Reference(acroform)),
	])));
	doc.trailer.set("Root", Object::Reference(catalog));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("cycle fixture saves");
	let result = inspect_catalog(&bytes, "inspect").expect("catalog inspect");
	assert!(result.catalog.form_names_truncated);
	assert_eq!(result.catalog.form_names, vec!["cycle"]);
}

#[test]
fn inspect_catalog_marks_depth_bound() {
	let mut doc = Document::with_version("1.7");
	let mut child = doc.new_object_id();
	for index in 0..20 {
		let parent = doc.new_object_id();
		doc.objects.insert(parent, Object::Dictionary(Dictionary::from_iter([
			("T", Object::string_literal(format!("depth-{index}"))),
			("Kids", Object::Array(vec![Object::Reference(child)])),
		])));
		child = parent;
	}
	let fields = doc.new_object_id();
	doc.objects.insert(fields, Object::Array(vec![Object::Reference(child)]));
	let acroform = doc.new_object_id();
	doc.objects.insert(acroform, Object::Dictionary(Dictionary::from_iter([("Fields", Object::Reference(fields))])));
	let catalog = doc.new_object_id();
	doc.objects.insert(catalog, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Catalog".to_vec())),
		("AcroForm", Object::Reference(acroform)),
	])));
	doc.trailer.set("Root", Object::Reference(catalog));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("depth fixture saves");
	let result = inspect_catalog(&bytes, "inspect").expect("catalog inspect");
	assert!(result.catalog.form_names_truncated);
	let expected = (3..20).rev().map(|index| format!("depth-{index}")).collect::<Vec<_>>();
	assert_eq!(result.catalog.form_names, expected);
}

#[test]
fn inspect_catalog_rejects_oversized_strings_inside_admitted_metadata_window() {
	let mut doc = Document::with_version("1.7");
	let info = doc.new_object_id();
	let mut dictionary = Dictionary::new();
	let mut utf16 = vec![0xfe, 0xff];
	for _ in 0..2046 { utf16.extend_from_slice(&[0x20, 0xac]); }
	dictionary.set("OversizedDecoded", Object::String(utf16, StringFormat::Literal));
	let oversized_key = "x".repeat(4097);
	dictionary.set(oversized_key.as_bytes(), Object::string_literal("oversized key"));
	dictionary.set("OversizedInput", Object::string_literal("x".repeat(4097)));
	dictionary.set("ExactInput", Object::string_literal("x".repeat(4096)));
	dictionary.set("Good", Object::string_literal("retained"));
	doc.objects.insert(info, Object::Dictionary(dictionary));
	doc.trailer.set("Info", Object::Reference(info));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("string fixture saves");
	let result = inspect_catalog(&bytes, "inspect").expect("catalog inspect");
	assert!(!result.catalog.metadata.contains_key("OversizedDecoded"));
	assert!(!result.catalog.metadata.contains_key("OversizedInput"));
	assert!(!result.catalog.metadata.contains_key(&oversized_key));
	assert_eq!(result.catalog.metadata.get("ExactInput").map(String::len), Some(4096));
	assert_eq!(result.catalog.metadata.get("Good").map(String::as_str), Some("retained"));
}

#[test]
fn inspect_catalog_marks_an_omitted_long_form_name() {
    let mut doc = Document::load_mem(&catalog_pdf()).expect("load synthetic catalog");
    let catalog = doc.trailer.get(b"Root").unwrap().as_reference().unwrap();
    let form = doc.get_dictionary(catalog).unwrap().get(b"AcroForm").unwrap().as_reference().unwrap();
    let long_name = doc.add_object(Object::string_literal("n".repeat(4097)));
    let long_field = doc.add_object(lopdf::dictionary! { "T" => long_name });
    let other_field = doc.add_object(lopdf::dictionary! { "T" => Object::string_literal("available") });
    doc.get_dictionary_mut(form).unwrap().set("Fields", vec![Object::Reference(other_field), Object::Reference(long_field)]);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).expect("synthetic form PDF saves");
    let catalog = inspect_catalog(&bytes, "inspect").expect("catalog inspect").catalog;
    assert_eq!(catalog.form_names, vec!["available"]);
    assert!(catalog.form_names_truncated);
}
