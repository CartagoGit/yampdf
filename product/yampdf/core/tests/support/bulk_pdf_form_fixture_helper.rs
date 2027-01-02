//! Shared unsigned file-merge fixtures for text widgets and page links.

use lopdf::{Dictionary, Document, Object, ObjectId, Stream, dictionary, text_string};

pub(super) const ROOT: ObjectId = (1, 0);
const PAGE_TREE: ObjectId = (2, 0);
pub(super) const PAGE: ObjectId = (3, 0);
const FONT: ObjectId = (4, 0);
const CONTENT: ObjectId = (5, 0);
pub(super) const FIELD: ObjectId = (6, 0);
const WIDGET: ObjectId = (7, 0);
const APPEARANCE: ObjectId = (8, 0);
const DIRECT_LINK: ObjectId = (9, 0);
const ACTION_LINK: ObjectId = (10, 0);
const URI_LINK: ObjectId = (11, 0);
pub(super) const SOURCE_FORM: ObjectId = (12, 0);
pub(super) const SITE: &[u8] = b"https://example.test/label";

#[derive(Clone, Copy)]
pub(super) enum Form {
    None,
    Split,
    Combined,
}

pub(super) fn fixture(form: Form, width: i64, marker: &str) -> Document {
    let mut document = Document::with_version("1.4");
    document.reference_table.cross_reference_type = lopdf::xref::XrefType::CrossReferenceTable;
    let resources = dictionary! { "Font" => dictionary! { "Helv" => Object::Reference(FONT) } };
    let mut catalog = dictionary! { "Type" => "Catalog", "Pages" => Object::Reference(PAGE_TREE) };
    let mut page = dictionary! {
        "Type" => "Page", "Parent" => Object::Reference(PAGE_TREE),
        "MediaBox" => vec![0.into(), 0.into(), width.into(), 100.into()],
        "CropBox" => vec![5.into(), 5.into(), (width - 10).into(), 90.into()],
        "Rotate" => 90,
        "Resources" => resources.clone(), "Contents" => Object::Reference(CONTENT),
    };
    document.objects.insert(PAGE_TREE, dictionary! {
        "Type" => "Pages", "Count" => 1, "Kids" => vec![Object::Reference(PAGE)],
    }.into());
    document.objects.insert(FONT, dictionary! {
        "Type" => "Font", "Subtype" => "Type1", "BaseFont" => "Helvetica",
    }.into());
    document.objects.insert(CONTENT, Stream::new(Dictionary::new(),
        format!("BT /Helv 9 Tf 12 20 Td ({marker}) Tj ET\n").into_bytes(),
    ).into());

    if !matches!(form, Form::None) {
        let mut field = dictionary! {
            "FT" => "Tx", "T" => text_string("Étiquette"),
            "V" => text_string(marker), "DV" => text_string("default"), "Ff" => 2,
            "DA" => Object::string_literal(b"/Helv 10 Tf 0 g".to_vec()),
        };
        let widget = dictionary! {
            "Type" => "Annot", "Subtype" => "Widget",
            "Rect" => vec![30.into(), 30.into(), 80.into(), 50.into()],
            "P" => Object::Reference(PAGE), "F" => 4,
            "AP" => dictionary! { "N" => Object::Reference(APPEARANCE) },
        };
        let widget_id = match form {
            Form::Split => {
                let mut widget = widget;
                widget.set("Parent", Object::Reference(FIELD));
                document.objects.insert(WIDGET, widget.into());
                field.set("Kids", vec![Object::Reference(WIDGET)]);
                WIDGET
            }
            Form::Combined => {
                for (key, value) in widget {
                    field.set(key, value);
                }
                FIELD
            }
            Form::None => unreachable!(),
        };
        document.objects.insert(FIELD, field.into());
        document.objects.insert(APPEARANCE, Stream::new(dictionary! {
            "Type" => "XObject", "Subtype" => "Form",
            "BBox" => vec![0.into(), 0.into(), 50.into(), 20.into()],
            "Resources" => resources.clone(),
        }, format!("q BT /Helv 10 Tf 4 5 Td ({marker}) Tj ET Q\n").into_bytes()).into());
        let mut link = dictionary! {
            "Type" => "Annot", "Subtype" => "Link",
            "Rect" => vec![10.into(), 60.into(), 40.into(), 70.into()],
        };
        let destination = vec![Object::Reference(PAGE), Object::Name(b"Fit".to_vec())];
        link.set("Dest", destination.clone());
        document.objects.insert(DIRECT_LINK, link.clone().into());
        link.remove(b"Dest");
        link.set("A", dictionary! { "S" => "GoTo", "D" => destination });
        document.objects.insert(ACTION_LINK, link.clone().into());
        link.set("A", dictionary! { "S" => "URI", "URI" => Object::string_literal(SITE.to_vec()) });
        document.objects.insert(URI_LINK, link.into());
        page.set("Annots", vec![widget_id, DIRECT_LINK, ACTION_LINK, URI_LINK]
            .into_iter().map(Object::Reference).collect::<Vec<_>>());

        document.objects.insert(SOURCE_FORM, dictionary! {
            "Fields" => vec![Object::Reference(FIELD)],
            "DA" => Object::string_literal(b"/Helv 0 Tf 0 g".to_vec()), "DR" => resources,
            "NeedAppearances" => false,
        }.into());
        catalog.set("AcroForm", Object::Reference(SOURCE_FORM));
    }

    document.objects.insert(ROOT, catalog.into());
    document.objects.insert(PAGE, page.into());
    document.max_id = document.objects.keys().last().unwrap().0;
    document.trailer.set("Root", Object::Reference(ROOT));
    document
}
