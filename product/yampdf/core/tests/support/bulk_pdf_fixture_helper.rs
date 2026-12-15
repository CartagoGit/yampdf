//! Shared deterministic one-page PDF fixture for bulk merge proofs.

use lopdf::{Dictionary, Document, Object, Stream};

pub(crate) const CORPUS_SEED: u64 = 0x5941_4d50_4446_0001;

pub(crate) fn image_bytes(index: usize) -> [u8; 12] {
    let value = (CORPUS_SEED ^ index as u64).to_le_bytes();
    [value[0], value[1], value[2], 255, value[3], value[4], value[5], 255,
     value[6], value[7], value[0], 255]
}

/// One page with geometry and an image derived deterministically from index.
pub(crate) fn fixture(index: usize) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let pages_id = doc.new_object_id();
    let page_id = doc.new_object_id();
    let image_id = doc.new_object_id();
    let content_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();

    let mut image_dict = Dictionary::new();
    image_dict.set("Type", Object::Name(b"XObject".to_vec()));
    image_dict.set("Subtype", Object::Name(b"Image".to_vec()));
    image_dict.set("Width", Object::Integer(2));
    image_dict.set("Height", Object::Integer(2));
    image_dict.set("ColorSpace", Object::Name(b"DeviceRGB".to_vec()));
    image_dict.set("BitsPerComponent", Object::Integer(8));
    let mut image = Stream::new(image_dict, image_bytes(index).to_vec());
    image.compress().expect("compress deterministic fixture image");
    doc.objects.insert(image_id, Object::Stream(image));

    let content = b"q 2 0 0 2 10 10 cm /Im0 Do Q\n".to_vec();
    doc.objects.insert(content_id, Object::Stream(Stream::new(Dictionary::new(), content)));

    let mut xobjects = Dictionary::new();
    xobjects.set("Im0", Object::Reference(image_id));
    let mut resources = Dictionary::new();
    resources.set("XObject", Object::Dictionary(xobjects));
    let mut page = Dictionary::new();
    page.set("Type", Object::Name(b"Page".to_vec()));
    page.set("Parent", Object::Reference(pages_id));
    page.set("MediaBox", Object::Array(vec![
        Object::Integer(0), Object::Integer(0),
        Object::Integer(360 + (index % 400) as i64),
        Object::Integer(420 + (index / 400) as i64),
    ]));
    page.set("Resources", Object::Dictionary(resources));
    page.set("Contents", Object::Reference(content_id));
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    doc.objects.insert(pages_id, Object::Dictionary(pages));
    doc.objects.insert(catalog_id, Object::Dictionary(Dictionary::from_iter([
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).expect("serialize deterministic fixture");
    bytes
}
