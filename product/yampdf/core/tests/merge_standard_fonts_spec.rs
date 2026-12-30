//! Only complete, interchangeable built-in fonts may share an output object.
use lopdf::{Dictionary, Document, Object, ObjectId, dictionary};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use yampdf::pdf_service::{BulkMergeLimits, merge_bytes, merge_files_to_path};

fn fixture(width: i64, face: &str, customize: impl FnOnce(&mut Dictionary)) -> Vec<u8> {
    let mut doc = Document::with_version("1.5");
    let pages = doc.new_object_id();
    let mut font = dictionary! { "Type" => "Font", "Subtype" => "Type1", "BaseFont" => face };
    customize(&mut font);
    let id = doc.add_object(font);
    let page = doc.add_object(dictionary! {
        "Type" => "Page", "Parent" => pages,
        "MediaBox" => vec![0.into(), 0.into(), width.into(), 120.into()],
        "Resources" => dictionary! { "Font" => dictionary! { "F1" => id } },
    });
    doc.objects.insert(pages, Object::Dictionary(dictionary! {
        "Type" => "Pages", "Kids" => vec![page.into()], "Count" => 1,
    }));
    let root = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages });
    doc.trailer.set("Root", root);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

fn font_ids(doc: &Document) -> Vec<ObjectId> {
    assert_eq!(doc.version, "1.5");
    doc.get_pages().values().enumerate().map(|(index, id)| {
        let page = doc.get_dictionary(*id).unwrap();
        let bounds = page.get(b"MediaBox").unwrap().as_array().unwrap();
        assert_eq!(bounds[2].as_i64().unwrap(), 100 + index as i64);
        let resources = page.get(b"Resources").unwrap().as_dict().unwrap();
        let fonts = resources.get(b"Font").unwrap().as_dict().unwrap();
        let font = fonts.get(b"F1").unwrap().as_reference().unwrap();
        assert!(doc.get_dictionary(font).unwrap().has_type(b"Font"));
        font
    }).collect()
}

#[test]
fn memory_merge_reuses_only_the_same_plain_face() {
    let inputs = ["Helvetica", "Courier", "Helvetica", "Courier"];
    let pages: Vec<_> = inputs.iter().enumerate()
        .map(|(i, name)| fixture(100 + i as i64, name, |_| {})).collect();
    let merged = merge_bytes(&pages, "merge").unwrap();
    let doc = Document::load_mem(&merged).unwrap();
    let ids = font_ids(&doc);
    assert_eq!(ids.len(), 4);
    assert_eq!(ids[..2], ids[2..]);
    assert_ne!(ids[0], ids[1]);
    for (id, face) in ids.iter().zip(inputs) {
        let font = doc.get_dictionary(*id).unwrap();
        assert_eq!(font.get(b"BaseFont").unwrap().as_name().unwrap(), face.as_bytes());
    }
}

#[test]
fn custom_fonts_and_optional_entries_stay_independent() {
    for (name, entry) in [
        ("MyFace", None),
        ("Helvetica", Some(("Encoding", "WinAnsiEncoding"))),
        ("Helvetica", Some(("Subtype", "TrueType"))),
        ("Helvetica", Some(("Name", "F1"))),
    ] {
        let pages = [100, 101].map(|width| fixture(width, name, |font| {
            if let Some((key, value)) = entry {
                font.set(key, value);
            }
        }));
        let doc = Document::load_mem(&merge_bytes(&pages, "merge").unwrap()).unwrap();
        let ids = font_ids(&doc);
        assert_ne!(ids[0], ids[1], "{name} {entry:?}");
    }
}

struct Scratch(PathBuf);

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn file_merge_charges_the_shared_font_once_and_rejects_one_less_object() {
    let path = std::env::temp_dir().join(format!("yampdf-fonts-{}", std::process::id()));
    fs::create_dir(&path).unwrap();
    let dir = Scratch(path);
    let paths = [100, 101, 102, 103].map(|width| {
        let path = dir.0.join(format!("{width}.pdf"));
        fs::write(&path, fixture(width, "Helvetica", |_| {})).unwrap();
        path
    });
    let target = dir.0.join("merged.pdf");
    let merge = |objects| {
        let limits = BulkMergeLimits::conservative(
            4, 32768, 8_000_000, objects, 4, 8_000_000, 8_000_000, 1_000_000, 4_000_000,
        );
        merge_files_to_path(&paths, &target, false, limits, &AtomicBool::new(false))
    };
    // Catalog, page tree, four pages and one font.
    assert!(merge(6).is_err());
    assert_eq!(fs::read_dir(&dir.0).unwrap().count(), paths.len());
    merge(7).unwrap();
    let ids = font_ids(&Document::load(target).unwrap());
    assert_eq!(ids, vec![ids[0]; paths.len()]);
}
