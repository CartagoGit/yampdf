//! Merge only interchangeable faces or identical programs, preserving page mappings.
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

fn embedded(width: i64, data: u8, length: i64, extra: bool, key: &str) -> Vec<u8> {
    let mut doc = Document::load_mem(&fixture(width, "Custom", |_| {})).unwrap();
    let mut program = lopdf::Stream::new(dictionary! { "Length1" => length }, vec![data; 4096]);
    program.compress().unwrap();
    if extra {
        program.dict.set("DecodeParms", Dictionary::new());
    }
    let stream = doc.add_object(program);
    let descriptor = doc.add_object(dictionary! { "Type" => "FontDescriptor", key => stream });
    let map = doc.add_object(lopdf::Stream::new(Dictionary::new(), width.to_string().into_bytes()));
    let font = doc.objects.values_mut().find_map(|obj| {
        obj.as_dict_mut().ok().filter(|dict| dict.has_type(b"Font"))
    }).unwrap();
    font.set("Subtype", "TrueType");
    font.set("FontDescriptor", descriptor);
    font.set("ToUnicode", map);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

fn program_ids(doc: &Document, key: &[u8]) -> Vec<ObjectId> {
    let mut descriptors = std::collections::BTreeSet::new();
    font_ids(doc).into_iter().enumerate().map(|(index, id)| {
        let font = doc.get_dictionary(id).unwrap();
        let map = font.get(b"ToUnicode").unwrap().as_reference().unwrap();
        let content = &doc.get_object(map).unwrap().as_stream().unwrap().content;
        assert_eq!(content, (100 + index).to_string().as_bytes());
        let descriptor = font.get(b"FontDescriptor").unwrap().as_reference().unwrap();
        assert!(descriptors.insert(descriptor));
        doc.get_dictionary(descriptor).unwrap().get(key).unwrap().as_reference().unwrap()
    }).collect()
}

#[test]
fn memory_merge_shares_only_identical_supported_truetype_programs() {
    let inputs = [
        embedded(100, 1, 4096, false, "FontFile2"),
        embedded(101, 2, 4096, false, "FontFile2"),
        embedded(102, 1, 4095, false, "FontFile2"),
        embedded(103, 1, 4096, true, "FontFile2"),
        embedded(104, 1, 4096, true, "FontFile2"),
        embedded(105, 1, 4096, false, "FontFile2"),
    ];
    let doc = Document::load_mem(&merge_bytes(&inputs, "merge").unwrap()).unwrap();
    let ids = program_ids(&doc, b"FontFile2");
    assert_eq!(ids[0], ids[5]);
    assert_eq!(ids.iter().collect::<std::collections::BTreeSet<_>>().len(), 5);
    let other = [100, 101].map(|w| embedded(w, 1, 4096, false, "Other"));
    let doc = Document::load_mem(&merge_bytes(&other, "merge").unwrap()).unwrap();
    let ids = program_ids(&doc, b"Other");
    assert_ne!(ids[0], ids[1]);
}

#[test]
fn file_merge_preserves_separate_descriptors_and_text_maps() {
    let path = std::env::temp_dir().join(format!("yampdf-programs-{}", std::process::id()));
    fs::create_dir(&path).unwrap();
    let dir = Scratch(path);
    let paths = [100, 101].map(|width| {
        let path = dir.0.join(format!("{width}.pdf"));
        fs::write(&path, embedded(width, 1, 4096, false, "FontFile2")).unwrap();
        path
    });
    let target = dir.0.join("merged.pdf");
    let limits = BulkMergeLimits::conservative(
        2, 32768, 8_000_000, 11, 2, 8_000_000, 8_000_000, 1_000_000, 4_000_000,
    );
    merge_files_to_path(&paths, &target, false, limits, &AtomicBool::new(false)).unwrap();
    let ids = program_ids(&Document::load(target).unwrap(), b"FontFile2");
    assert_eq!(ids[0], ids[1]);
}

#[test]
fn uniform_pages_share_resources_but_mixed_fonts_keep_their_own_maps() {
    let mut inputs: Vec<_> = (100..164).map(|w| fixture(w, "Helvetica", |_| {})).collect();
    let merged = merge_bytes(&inputs, "merge").unwrap();
    let mut doc = Document::load_mem(&merged).unwrap();
    let pages = doc.get_pages();
    let shared = doc.get_dictionary(pages[&1]).unwrap().get(b"Resources").unwrap().as_reference().unwrap();
    let resources = doc.get_object(shared).unwrap().clone();
    let mut direct = Vec::new();
    for &page in pages.values() {
        let dict = doc.get_dictionary_mut(page).unwrap();
        assert_eq!(dict.get(b"Resources").unwrap().as_reference().unwrap(), shared);
        dict.set("Resources", resources.clone());
    }
    doc.objects.remove(&shared);
    doc.save_to(&mut direct).unwrap();
    assert!(merged.len() < direct.len());
    assert_eq!(font_ids(&doc).len(), 64);

    inputs[63] = fixture(163, "Courier", |_| {});
    let mixed = Document::load_mem(&merge_bytes(&inputs, "merge").unwrap()).unwrap();
    let ids = font_ids(&mixed);
    assert_ne!(ids[0], ids[63]);
}

#[test]
fn extra_page_resources_and_distinct_font_names_remain_local() {
    let source = fixture(100, "Helvetica", |_| {});
    for extra in [true, false] {
        let mut doc = Document::load_mem(&source).unwrap();
        let id = doc.get_pages()[&1];
        let resources = doc.get_dictionary_mut(id).unwrap()
            .get_mut(b"Resources").unwrap().as_dict_mut().unwrap();
        if extra {
            resources.set("ProcSet", vec![Object::Name(b"Text".to_vec())]);
        } else {
            let fonts = resources.get_mut(b"Font").unwrap().as_dict_mut().unwrap();
            let font = fonts.remove(b"F1").unwrap();
            fonts.set("Body", font);
        }
        let mut modified = Vec::new();
        doc.save_to(&mut modified).unwrap();
        let mut pages = vec![modified; 10];
        if !extra {
            pages[9] = source.clone();
        }
        let output = Document::load_mem(&merge_bytes(&pages, "merge").unwrap()).unwrap();
        for (page, id) in output.get_pages() {
            let local = output.get_dictionary(id).unwrap().get(b"Resources").unwrap().as_dict().unwrap();
            assert_eq!(local.has(b"ProcSet"), extra);
            let fonts = local.get(b"Font").unwrap().as_dict().unwrap();
            assert_eq!(fonts.has(b"Body"), !extra && page != 10);
            assert_eq!(fonts.has(b"F1"), extra || page == 10);
        }
    }
}

#[test]
fn packed_pages_round_trip_across_object_stream_boundaries() {
    let inputs: Vec<_> = (100..356).map(|w| fixture(w, "Helvetica", |_| {})).collect();
    let merged = merge_bytes(&inputs, "merge").unwrap();
    assert!(merged.windows(7).any(|w| w == b"/ObjStm"));
    let doc = Document::load_mem(&merged).unwrap();
    assert_eq!(doc.version, "1.5");
    let pages = doc.get_pages();
    assert_eq!(pages.len(), inputs.len());
    for (number, page) in pages {
        let dict = doc.get_dictionary(page).unwrap();
        let bounds = dict.get(b"MediaBox").unwrap().as_array().unwrap();
        assert_eq!(bounds[2].as_i64().unwrap(), 99 + i64::from(number));
        let resources = dict.get_deref(b"Resources", &doc).unwrap().as_dict().unwrap();
        let fonts = resources.get(b"Font").unwrap().as_dict().unwrap();
        assert!(fonts.get_deref(b"F1", &doc).unwrap().as_dict().unwrap().has_type(b"Font"));
    }
}

#[test]
fn small_merges_and_indirect_values_keep_the_plain_writer() {
    let source = fixture(100, "Helvetica", |_| {});
    let small = merge_bytes(&vec![source.clone(); 7], "merge").unwrap();
    assert!(!small.windows(7).any(|w| w == b"/ObjStm"));
    let mut doc = Document::load_mem(&source).unwrap();
    let page = doc.get_pages()[&1];
    let rotation = doc.add_object(Object::Integer(90));
    doc.get_dictionary_mut(page).unwrap().set("Rotate", rotation);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    let merged = merge_bytes(&vec![bytes; 8], "merge").unwrap();
    assert!(!merged.windows(7).any(|w| w == b"/ObjStm"));
    let result = Document::load_mem(&merged).unwrap();
    for page in result.get_pages().into_values() {
        let dict = result.get_dictionary(page).unwrap();
        assert_eq!(dict.get_deref(b"Rotate", &result).unwrap().as_i64().unwrap(), 90);
    }
}

#[test]
fn large_dictionary_payloads_stay_outside_object_streams() {
    let source = fixture(100, "Helvetica", |_| {});
    let mut doc = Document::load_mem(&source).unwrap();
    let page = doc.get_pages()[&1];
    let payload = vec![b'x'; 512 * 1024];
    doc.get_dictionary_mut(page).unwrap().set("PrivateData", Object::string_literal(payload.clone()));
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    let merged = merge_bytes(&[bytes.as_slice(); 8], "merge").unwrap();
    assert!(!merged.windows(7).any(|w| w == b"/ObjStm"));
    let result = Document::load_mem(&merged).unwrap();
    let pages = result.get_pages();
    assert_eq!(pages.len(), 8);
    for id in pages.into_values() {
        let data = result.get_dictionary(id).unwrap().get(b"PrivateData").unwrap();
        assert_eq!(data.as_str().unwrap(), payload);
    }
}
