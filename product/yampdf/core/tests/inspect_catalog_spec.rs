use lopdf::{Dictionary, Document, Object};
use yampdf::pdf_service::{inspect, inspect_catalog};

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
	doc.objects.insert(pages, Object::Dictionary(Dictionary::from_iter([
		("Type", Object::Name(b"Pages".to_vec())),
		("Kids", Object::Array(vec![])),
		("Count", Object::Integer(0)),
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
	let first = doc.new_object_id();
	doc.objects.insert(first, Object::Dictionary(Dictionary::from_iter([
		("Title", Object::string_literal("First")),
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
	doc.objects.insert(name_tree, Object::Dictionary(Dictionary::from_iter([
		("EmbeddedFiles", Object::Reference(names)),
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
fn catalog_is_absent_by_default_and_bounded_opt_in_is_deterministic() {
	let bytes = catalog_pdf();
	assert!(inspect(&bytes, "inspect").expect("default inspect").catalog.is_none());
	let catalog = inspect_catalog(&bytes, "inspect").expect("catalog inspect").catalog.expect("opt-in catalog");
	assert_eq!(catalog.metadata.get("Title").map(String::as_str), Some("short title"));
	assert_eq!(catalog.form_names, vec!["customer.name"]);
	assert!(!catalog.form_names_truncated);
	assert_eq!(catalog.page_labels, vec!["0:Front-"]);
	assert_eq!(catalog.bookmarks, vec![("First".to_owned(), None), ("Second".to_owned(), None)]);
	assert_eq!(catalog.attachments, vec!["report.txt"]);
}
