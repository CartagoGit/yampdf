use lopdf::{Dictionary, Document, Object, StringFormat};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use yampdf::pdf_service::{inspect, inspect_catalog};
use yampdf::transport::worker_service::handle;

fn catalog_pdf() -> Vec<u8> {
	let mut doc = Document::with_version("1.7");
	let field = doc.new_object_id();
	doc.objects.insert(field, Object::Dictionary(Dictionary::from_iter([
		("T", Object::string_literal("customer.name")),
	])));
	let fields = doc.new_object_id();
	doc.objects.insert(fields, Object::Array(vec![Object::Reference(field)]));
	let acroform = doc.new_object_id();
	doc.objects.insert(acroform, Object::Dictionary(Dictionary::from_iter([
		("Fields", Object::Reference(fields)),
	])));
	let pages = doc.new_object_id();
	let page = doc.new_object_id();
	doc.objects.insert(page, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Page".to_vec())),
		("Parent", Object::Reference(pages)),
		("MediaBox", Object::Array(vec![0.into(), 0.into(), 612.into(), 792.into()])),
	])));
	doc.objects.insert(pages, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Pages".to_vec())),
		("Kids", Object::Array(vec![Object::Reference(page)])),
		("Count", Object::Integer(1)),
	])));
	let catalog = doc.new_object_id();
	let labels = doc.new_object_id();
	doc.objects.insert(labels, Object::Dictionary(Dictionary::from_iter([
		("Nums", Object::Array(vec![Object::Integer(0), Object::Dictionary(Dictionary::from_iter([
			("P", Object::string_literal("Front-")),
		]))])),
	])));
	let second = doc.new_object_id();
	doc.objects.insert(second, Object::Dictionary(Dictionary::from_iter([
		("Title", Object::string_literal("Second")),
	])));
	let nested = doc.new_object_id();
	doc.objects.insert(nested, Object::Dictionary(Dictionary::from_iter([
		("Title", Object::string_literal("Nested")),
		("Dest", Object::Array(vec![Object::Reference(page), Object::Name(b"Fit".to_vec())])),
	])));
	doc.objects.get_mut(&second).unwrap().as_dict_mut().unwrap().set("First", Object::Reference(nested));
	let first = doc.new_object_id();
	doc.objects.insert(first, Object::Dictionary(Dictionary::from_iter([
		("Title", Object::string_literal("First")),
		("Dest", Object::Array(vec![Object::Reference(page), Object::Name(b"Fit".to_vec())])),
		("Next", Object::Reference(second)),
	])));
	let outlines = doc.new_object_id();
	doc.objects.insert(outlines, Object::Dictionary(Dictionary::from_iter([
		("First", Object::Reference(first)),
	])));
	let names = doc.new_object_id();
	doc.objects.insert(names, Object::Dictionary(Dictionary::from_iter([
		("Names", Object::Array(vec![Object::string_literal("report.txt"), Object::Dictionary(Dictionary::new())])),
	])));
	let name_tree = doc.new_object_id();
	let embedded_kids = doc.new_object_id();
	doc.objects.insert(embedded_kids, Object::Dictionary(Dictionary::from_iter([
		("Kids", Object::Array(vec![Object::Reference(names)])),
	])));
	doc.objects.insert(name_tree, Object::Dictionary(Dictionary::from_iter([
		("EmbeddedFiles", Object::Reference(embedded_kids)),
	])));
	doc.objects.insert(catalog, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Catalog".to_vec())),
		("Pages", Object::Reference(pages)),
		("AcroForm", Object::Reference(acroform)),
		("PageLabels", Object::Reference(labels)),
		("Outlines", Object::Reference(outlines)),
		("Names", Object::Reference(name_tree)),
	])));
	let info = doc.new_object_id();
	doc.objects.insert(info, Object::Dictionary(Dictionary::from_iter([
		("Title", Object::string_literal("short title")),
	])));
	doc.trailer.set("Root", Object::Reference(catalog));
	doc.trailer.set("Info", Object::Reference(info));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("synthetic catalog PDF saves");
	bytes
}

#[test]
fn inspect_catalog_is_absent_by_default_and_bounded_opt_in_is_deterministic() {
	let bytes = catalog_pdf();
	assert_eq!(inspect(&bytes, "inspect").expect("default inspect").pages, 1);
	let catalog = inspect_catalog(&bytes, "inspect").expect("catalog inspect").catalog;
	assert_eq!(catalog.metadata.get("Title").map(String::as_str), Some("short title"));
	assert_eq!(catalog.form_names, vec!["customer.name"]);
	assert!(!catalog.form_names_truncated);
	assert_eq!(catalog.page_labels, vec!["0:Front-"]);
	assert_eq!(catalog.bookmarks, vec![("First".to_owned(), Some(1)), ("Second".to_owned(), None), ("Nested".to_owned(), Some(1))]);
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
	assert!(catalog_shape.get("catalog").is_some(), "includeCatalog exposes bounded catalog projection");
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
fn inspect_catalog_form_graph_caps_entries_and_cycles() {
	let mut doc = Document::with_version("1.7");
	let pages = doc.new_object_id();
	doc.objects.insert(pages, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Pages".to_vec())),
		("Kids", Object::Array(vec![])),
		("Count", Object::Integer(0)),
	])));
	let mut fields = vec![Object::Null; 300];
	for index in 0..300 {
		let field = doc.new_object_id();
		doc.objects.insert(field, Object::Dictionary(Dictionary::from_iter([
			("T", Object::string_literal(format!("field-{index}"))),
		])));
		fields.push(Object::Reference(field));
	}
	let cycle = doc.new_object_id();
	doc.objects.insert(cycle, Object::Dictionary(Dictionary::from_iter([
		("T", Object::string_literal("cycle")),
		("Kids", Object::Array(vec![Object::Reference(cycle)])),
	])));
	fields.push(Object::Reference(cycle));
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
}

#[test]
fn inspect_catalog_rejects_oversized_strings_inside_admitted_metadata_window() {
	let mut doc = Document::with_version("1.7");
	let info = doc.new_object_id();
	let mut dictionary = Dictionary::new();
	let mut utf16 = vec![0xfe, 0xff];
	for _ in 0..2046 { utf16.extend_from_slice(&[0x20, 0xac]); }
	dictionary.set("OversizedDecoded", Object::String(utf16, StringFormat::Literal));
	dictionary.set("Good", Object::string_literal("retained"));
	doc.objects.insert(info, Object::Dictionary(dictionary));
	doc.trailer.set("Info", Object::Reference(info));
	let mut bytes = Vec::new();
	doc.save_to(&mut bytes).expect("string fixture saves");
	let result = inspect_catalog(&bytes, "inspect").expect("catalog inspect");
	assert!(!result.catalog.metadata.contains_key("OversizedDecoded"));
	assert_eq!(result.catalog.metadata.get("Good").map(String::as_str), Some("retained"));
}
