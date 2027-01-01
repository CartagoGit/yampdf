use std::fs;
use std::sync::atomic::AtomicBool;

use lopdf::xref::XrefType;
use lopdf::{dictionary, Document, Object, ObjectId, Stream};
use yampdf::compose_service::{compose, ComposeOptions};
use yampdf::io::process_guard::TempDir;
use yampdf::pdf::pdf_service::{
    arrange_pages, arrange_pages_in_order, inspect, merge_bytes, merge_files_to_path, repeat, split,
    BulkMergeLimits, PageParity, PageSelection,
};

fn limits() -> BulkMergeLimits {
    BulkMergeLimits::conservative(
        64,
        64 * 1024 * 1024,
        16 * 1024 * 1024 * 1024,
        1_500_000,
        500_000,
        8 * 1024 * 1024 * 1024,
        24_000_000,
        16 * 1024 * 1024,
        134_217_728,
    )
}

fn source_pdf(widths: &[i64], inherited_rotation: i64) -> Vec<u8> {
    let mut document = source_document(widths, inherited_rotation);
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    bytes
}

fn source_document(widths: &[i64], inherited_rotation: i64) -> Document {
    let mut document = Document::with_version("1.7");
    let pages_id = document.new_object_id();
    let mut page_ids = Vec::new();
    for (index, width) in widths.iter().enumerate() {
        let content_id = document.add_object(Stream::new(dictionary! {}, format!("page-{index}").into_bytes()));
        let page_id = document.add_object(dictionary! {
            "Type" => "Page", "Parent" => Object::Reference(pages_id),
            "MediaBox" => vec![0.into(), 0.into(), (*width).into(), 792.into()],
            "Resources" => dictionary! {}, "Contents" => Object::Reference(content_id),
        });
        page_ids.push(page_id);
    }
    document.objects.insert(pages_id, Object::Dictionary(dictionary! {
        "Type" => "Pages", "Kids" => page_ids.iter().copied().map(Object::Reference).collect::<Vec<_>>(),
        "Count" => page_ids.len() as i64, "Rotate" => inherited_rotation,
    }));
    let catalog_id = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => Object::Reference(pages_id) });
    document.trailer.set("Root", Object::Reference(catalog_id));
    document
}

fn versioned_pdf(widths: &[i64], header: &str, version: Option<(Object, bool)>) -> Vec<u8> {
    let mut document = source_document(widths, 0);
    document.version = header.to_string();
    // Keep old headers valid and prevent the fixture writer from raising them.
    document.reference_table.cross_reference_type = XrefType::CrossReferenceTable;
    if let Some((version, indirect)) = version {
        let version = if indirect {
            Object::Reference(document.add_object(version))
        } else {
            version
        };
        document.catalog_mut().unwrap().set("Version", version);
    }
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    assert!(bytes.starts_with(format!("%PDF-{header}").as_bytes()));
    bytes
}

#[test]
fn rebuilt_page_catalogs_preserve_the_effective_pdf_version() {
    let scratch = TempDir::create(&std::env::temp_dir(), "yampdf-version-proof-").unwrap();
    let first = versioned_pdf(&[80], "1.4", None);
    let first_path = scratch.path().join("first.pdf");
    fs::write(&first_path, &first).unwrap();
    let input_path = scratch.path().join("versioned.pdf");
    let selections = [
        PageSelection { source_index: 1, from: 2, to: Some(2), parity: PageParity::All, reverse: false, rotation_degrees: 0 },
        PageSelection { source_index: 0, from: 1, to: Some(1), parity: PageParity::All, reverse: false, rotation_degrees: 0 },
    ];
    let cases = [
        ("direct", "1.4", Object::Name(b"1.7".to_vec()), false, "1.7"),
        ("indirect", "1.4", Object::Name(b"2.0".to_vec()), true, "2.0"),
        ("lower", "1.7", Object::Name(b"1.4".to_vec()), false, "1.7"),
        ("number", "1.5", Object::Real(1.7), false, "1.5"),
        ("string", "1.5", Object::string_literal("1.7"), true, "1.5"),
        ("malformed", "1.5", Object::Name(b"1.99".to_vec()), false, "1.5"),
    ];
    for (case, header, version, indirect, expected) in cases {
        let input = versioned_pdf(&[120, 240], header, Some((version, indirect)));
        fs::write(&input_path, &input).unwrap();
        let streamed = scratch.path().join(format!("{case}-streamed.pdf"));
        merge_files_to_path(
            &[&first_path, &input_path], &streamed, false, limits(), &AtomicBool::new(false),
        ).unwrap();
        let inputs = [first.as_slice(), input.as_slice()];
        let split_pages = split(&input, &["2".to_string()], "split").unwrap();
        let [split_page] = <[Vec<u8>; 1]>::try_from(split_pages).expect("one split output");
        let composed = compose(
            &[first.clone(), input.clone()],
            &ComposeOptions { sheet_pt: [600.0, 850.0], margin_pt: 0.0, gap_pt: 0.0 },
            "compose",
        ).unwrap();
        assert_eq!(composed.sheets, 1, "{case} compose sheet count");
        let placements = composed.placements.iter().map(|placement| (
            placement.input, placement.page, placement.sheet, placement.x_pt, placement.y_pt,
        )).collect::<Vec<_>>();
        assert_eq!(
            placements,
            [(0, 1, 1, 0.0, 58.0), (1, 1, 1, 80.0, 58.0), (1, 2, 1, 200.0, 58.0)],
            "{case} compose placements"
        );
        let composed_document = Document::load_mem(&composed.pdf).unwrap();
        assert_eq!(composed_document.version, expected, "{case} compose version");
        assert!(composed_document.catalog().unwrap().get(b"Version").is_err(), "{case} compose catalog");
        let sheet = inspect(&composed.pdf, "inspect").unwrap();
        let mm_per_point = 25.4 / 72.0;
        assert_eq!(sheet.pages, 1, "{case} compose output pages");
        assert!((sheet.boxes_mm[0].0 - 600.0 * mm_per_point).abs() < 0.001, "{case} compose sheet width");
        assert!((sheet.boxes_mm[0].1 - 850.0 * mm_per_point).abs() < 0.001, "{case} compose sheet height");
        let outputs = [
            ("binary merge", merge_bytes(&inputs, "merge").unwrap(), &[80, 120, 240][..]),
            ("streamed merge", fs::read(&streamed).unwrap(), &[80, 120, 240][..]),
            ("arrange", arrange_pages(&inputs, &selections, limits(), false, "arrangePages").unwrap(), &[240, 80][..]),
            ("split", split_page, &[240][..]),
            ("repeat", repeat(&input, 2, "repeat").unwrap(), &[120, 240, 120, 240][..]),
        ];
        for (operation, output, expected_widths) in outputs {
            let document = Document::load_mem(&output).unwrap();
            assert_eq!(document.version, expected, "{case} {operation}");
            assert!(document.catalog().unwrap().get(b"Version").is_err(), "{case} {operation}");
            let widths = pages(&output).into_iter().map(|(_, width, _)| width).collect::<Vec<_>>();
            assert_eq!(widths, expected_widths, "{case} {operation}");
        }
    }
}

fn source_pdf_with_indirect_rotation() -> Vec<u8> {
    let mut document = Document::load_mem(&source_pdf(&[100, 200], 0)).unwrap();
    let pages_id = match document.catalog().unwrap().get(b"Pages").unwrap() {
        Object::Reference(id) => *id,
        _ => panic!("page tree is indirect"),
    };
    let inherited_id = document.add_object(Object::Integer(90));
    document.get_object_mut(pages_id).unwrap().as_dict_mut().unwrap()
        .set("Rotate", Object::Reference(inherited_id));
    let own_id = document.add_object(Object::Integer(180));
    let first_page = document.get_pages()[&1];
    document.get_object_mut(first_page).unwrap().as_dict_mut().unwrap()
        .set("Rotate", Object::Reference(own_id));
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    bytes
}

fn pages(bytes: &[u8]) -> Vec<(ObjectId, i64, i64)> {
    let document = Document::load_mem(bytes).unwrap();
    document.get_pages().values().map(|id| {
        let page = document.get_object(*id).unwrap().as_dict().unwrap();
        let media = page.get(b"MediaBox").unwrap().as_array().unwrap();
        let width = media[2].as_i64().unwrap();
        let rotation = page.get(b"Rotate").unwrap().as_i64().unwrap();
        assert!(page.get(b"Resources").is_ok(), "resources survive import");
        (*id, width, rotation)
    }).collect()
}

#[test]
fn split_copies_only_selected_content_and_keeps_shared_inherited_resources() {
    let mut source = Document::load_mem(&source_pdf(&[200, 300], 90)).unwrap();
    let source_pages = source.get_pages();
    let page_tree = source.catalog().unwrap().get(b"Pages").unwrap().as_reference().unwrap();
    let font = source.add_object(dictionary! { "Type" => "Font", "Subtype" => "Type1", "BaseFont" => "Helvetica" });
    source.get_dictionary_mut(page_tree).unwrap().set("Resources", dictionary! {
        "Font" => dictionary! { "F1" => Object::Reference(font) },
    });
    let markers = ["retained split text", "excluded split text"];
    for (number, marker) in (1..=2).zip(markers) {
        let page_id = source_pages[&number];
        source.get_dictionary_mut(page_id).unwrap().remove(b"Resources");
        let content_id = source.get_page_contents(page_id)[0];
        let content = format!("BT /F1 12 Tf 25 25 Td ({marker}) Tj ET");
        source.get_object_mut(content_id).unwrap().as_stream_mut().unwrap().set_content(content.into_bytes());
    }
    let link = source.add_object(dictionary! {
        "Type" => "Annot", "Subtype" => "Link", "Rect" => vec![0.into(), 0.into(), 20.into(), 20.into()],
        "Dest" => vec![source_pages[&2].into(), Object::Name(b"Fit".to_vec())],
    });
    source.get_dictionary_mut(source_pages[&1]).unwrap().set("Annots", vec![Object::Reference(link)]);
    let metadata = source.add_object(Stream::new(
        dictionary! { "Type" => "Metadata", "Subtype" => "XML" },
        b"<test>source-wide split metadata</test>".to_vec(),
    ));
    source.catalog_mut().unwrap().set("Metadata", Object::Reference(metadata));
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();

    let outputs = split(&bytes, &["2-".into(), "1".into(), "1-2".into()], "split").unwrap();
    assert_eq!(
        outputs.iter().map(|bytes| pages(bytes).iter().map(|(_, width, rotation)| (*width, *rotation)).collect::<Vec<_>>()).collect::<Vec<_>>(),
        [vec![(300, 90)], vec![(200, 90)], vec![(200, 90), (300, 90)]],
    );
    let selected = Document::load_mem(&outputs[1]).unwrap();
    let page = selected.get_dictionary(selected.get_pages()[&1]).unwrap();
    let font = page.get(b"Resources").unwrap().as_dict().unwrap()
        .get(b"Font").unwrap().as_dict().unwrap().get(b"F1").unwrap().as_reference().unwrap();
    assert_eq!(selected.get_dictionary(font).unwrap().get(b"BaseFont").unwrap().as_name().unwrap(), b"Helvetica");
    let streams: Vec<_> = selected.objects.values().filter_map(|object| object.as_stream().ok())
        .map(|stream| stream.get_plain_content().unwrap()).collect();
    let contains = |needle: &str| streams.iter().any(|stream| {
        stream.windows(needle.len()).any(|window| window == needle.as_bytes())
    });
    assert!(contains(markers[0]));
    assert!(!contains(markers[1]));
    assert!(!contains("source-wide split metadata"));

    let link_destination = |document: &Document| {
        let page = document.get_dictionary(document.get_pages()[&1]).unwrap();
        let link = page.get(b"Annots").unwrap().as_array().unwrap()[0].as_reference().unwrap();
        document.get_dictionary(link).unwrap().get(b"Dest").ok()
            .map(|destination| destination.as_array().unwrap()[0].as_reference().unwrap())
    };
    assert_eq!(link_destination(&selected), None);
    let all = Document::load_mem(&outputs[2]).unwrap();
    assert_eq!(link_destination(&all), Some(all.get_pages()[&2]));
}

#[test]
fn split_resolves_indirect_destinations_and_actions() {
    let mut source = Document::load_mem(&source_pdf(&[200, 300], 0)).unwrap();
    let pages = source.get_pages();
    let destination = source.add_object(vec![pages[&2].into(), Object::Name(b"Fit".to_vec())]);
    let action = source.add_object(dictionary! { "S" => "GoTo", "D" => Object::Reference(destination) });
    let remote_action = dictionary! { "S" => "GoToR", "F" => Object::string_literal("other.pdf"), "D" => vec![0.into(), Object::Name(b"Fit".to_vec())] };
    let links: Vec<_> = [
        ("Dest", Object::Reference(destination)),
        ("A", Object::Reference(action)),
        ("A", Object::Dictionary(remote_action)),
    ].into_iter().map(|(key, value)| {
        let mut link = dictionary! {
            "Type" => "Annot", "Subtype" => "Link", "Rect" => vec![0.into(), 0.into(), 20.into(), 20.into()],
        };
        link.set(key, value);
        Object::Reference(source.add_object(link))
    }).collect();
    source.get_dictionary_mut(pages[&1]).unwrap().set("Annots", links);
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();

    let outputs = split(&bytes, &["1".into(), "1-2".into()], "split").unwrap();
    for (index, bytes) in outputs.iter().enumerate() {
        let result = Document::load_mem(bytes).unwrap();
        let pages = result.get_pages();
        let page = result.get_dictionary(pages[&1]).unwrap();
        let annotation = |index| {
            let links = page.get(b"Annots").unwrap().as_array().unwrap();
            result.get_dictionary(links.get(index).map(Object::as_reference).unwrap().unwrap()).unwrap()
        };
        let local = |value: &Object| {
            result.dereference(value).unwrap().1.as_array().unwrap()[0].as_reference().unwrap()
        };
        let remote = annotation(2).get(b"A").unwrap().as_dict().unwrap();
        assert_eq!(remote.get(b"S").unwrap().as_name().unwrap(), b"GoToR");
        if index == 0 {
            assert!(annotation(0).get(b"Dest").is_err());
            assert!(annotation(1).get(b"A").is_err());
        } else {
            assert_eq!(local(annotation(0).get(b"Dest").unwrap()), pages[&2]);
            let action = annotation(1).get(b"A").unwrap().as_reference().unwrap();
            assert_eq!(local(result.get_dictionary(action).unwrap().get(b"D").unwrap()), pages[&2]);
        }
    }
}

#[test]
fn arrangement_preserves_order_duplicates_resources_boxes_and_inherited_rotation() {
    let first = source_pdf(&[100, 200, 300, 400], 90);
    let second = source_pdf(&[500], 0);
    let output = arrange_pages(&[first, second], &[
        PageSelection { source_index: 0, from: 1, to: Some(4), parity: PageParity::Odd, reverse: true, rotation_degrees: 90 },
        PageSelection { source_index: 1, from: 1, to: None, parity: PageParity::All, reverse: false, rotation_degrees: 270 },
        PageSelection { source_index: 0, from: 2, to: Some(2), parity: PageParity::All, reverse: false, rotation_degrees: 0 },
        PageSelection { source_index: 0, from: 2, to: Some(4), parity: PageParity::Even, reverse: true, rotation_degrees: 0 },
    ], limits(), false, "arrangePages").unwrap();
    let output_pages = pages(&output);
    assert_eq!(output_pages.iter().map(|(_, width, _)| *width).collect::<Vec<_>>(), [300, 100, 500, 200, 400, 200]);
    assert_eq!(output_pages.iter().map(|(_, _, rotation)| *rotation).collect::<Vec<_>>(), [180, 180, 270, 90, 90, 90]);
    assert_eq!(output_pages.iter().map(|(id, _, _)| *id).collect::<std::collections::BTreeSet<_>>().len(), 6,
        "repeating a source page creates a distinct page dictionary");
    let geometry = inspect(&output, "inspect").unwrap();
    assert_eq!(geometry.pages, 6);
    let pt_to_mm = 25.4 / 72.0;
    assert!((geometry.boxes_mm[0].0 - 300.0 * pt_to_mm).abs() < 0.001, "geometry={:?}", geometry.boxes_mm);
    assert!((geometry.boxes_mm[0].1 - 792.0 * pt_to_mm).abs() < 0.001);
    assert!((geometry.boxes_mm[2].0 - 792.0 * pt_to_mm).abs() < 0.001,
        "quarter-turn geometry follows the effective rotation");
    let document = Document::load_mem(&output).unwrap();
    let content_ids = document.get_page_contents(document.get_pages()[&1]);
    let content = document.get_object(content_ids[0]).unwrap().as_stream().unwrap().content.clone();
    assert_eq!(content, b"page-2", "page content survives resource import");
}

#[test]
fn collation_interleaves_uneven_reversed_scans_and_keeps_rotation() {
    let fronts = source_pdf(&[100, 200, 300, 400, 500], 0);
    let backs = source_pdf(&[600, 700], 90);
    let output = arrange_pages_in_order(&[fronts, backs], &[
        PageSelection { source_index: 0, from: 1, to: None, parity: PageParity::Odd, reverse: false, rotation_degrees: 0 },
        PageSelection { source_index: 1, from: 1, to: None, parity: PageParity::All, reverse: true, rotation_degrees: 90 },
        PageSelection { source_index: 0, from: 3, to: Some(3), parity: PageParity::All, reverse: false, rotation_degrees: 270 },
    ], limits(), false, true, "arrangePages").unwrap();
    let output_pages = pages(&output);
    let geometry: Vec<_> = output_pages.iter().map(|(_, width, turn)| (*width, *turn)).collect();
    assert_eq!(geometry, [(100, 0), (700, 180), (300, 270), (300, 0), (600, 180), (500, 0)]);
    assert_ne!(output_pages[2].0, output_pages[3].0, "a repeated page keeps its own rotation");
}

#[test]
fn arrangement_resolves_and_materializes_indirect_effective_rotation() {
    let source = source_pdf_with_indirect_rotation();
    let output = arrange_pages(&[source], &[
        PageSelection { source_index: 0, from: 1, to: Some(1), parity: PageParity::All, reverse: false, rotation_degrees: 90 },
        PageSelection { source_index: 0, from: 2, to: Some(2), parity: PageParity::All, reverse: false, rotation_degrees: 0 },
    ], limits(), false, "arrangePages").unwrap();
    let output = Document::load_mem(&output).unwrap();
    let pages = output.get_pages();
    assert_eq!(output.get_object(pages[&1]).unwrap().as_dict().unwrap().get(b"Rotate").unwrap().as_i64().unwrap(), 270);
    assert_eq!(output.get_object(pages[&2]).unwrap().as_dict().unwrap().get(b"Rotate").unwrap().as_i64().unwrap(), 90);
}

#[test]
fn arrangement_rejects_empty_selection_bad_bounds_and_document_features() {
    let source = source_pdf(&[100, 200], 0);
    let empty = PageSelection { source_index: 0, from: 2, to: Some(2), parity: PageParity::Odd, reverse: false, rotation_degrees: 0 };
    assert_eq!(arrange_pages(&[source.clone()], &[empty], limits(), false, "arrangePages").unwrap_err().code, "INVALID_INPUT");
    let off_by_one = PageSelection { source_index: 0, from: 1, to: Some(3), parity: PageParity::All, reverse: false, rotation_degrees: 0 };
    assert_eq!(arrange_pages(&[source.clone()], &[off_by_one], limits(), false, "arrangePages").unwrap_err().code, "INVALID_INPUT");

    let mut with_form = Document::load_mem(&source).unwrap();
    let catalog = with_form.catalog_mut().unwrap();
    catalog.set("Version", Object::Name(b"2.0".to_vec()));
    catalog.set("AcroForm", dictionary! {});
    let mut bytes = Vec::new();
    with_form.save_to(&mut bytes).unwrap();
    let one_page = PageSelection { source_index: 0, from: 1, to: Some(1), parity: PageParity::All, reverse: false, rotation_degrees: 0 };
    let error = arrange_pages(&[bytes], &[one_page], limits(), false, "arrangePages").unwrap_err();
    assert_eq!(error.code, "UNSUPPORTED_CAPABILITY");
    assert!(error.message.contains("/AcroForm"));

    let mut tagged = Document::load_mem(&source).unwrap();
    let page_id = tagged.get_pages()[&1];
    tagged.get_object_mut(page_id).unwrap().as_dict_mut().unwrap().set("StructParents", 0);
    let struct_tree_id = tagged.add_object(dictionary! { "Type" => "StructTreeRoot", "K" => Object::Null });
    let catalog = tagged.catalog_mut().unwrap();
    catalog.set("Lang", Object::Name(b"en-US".to_vec()));
    catalog.set("MarkInfo", dictionary! { "Marked" => true, "Type" => "MarkInfo" });
    catalog.set("StructTreeRoot", Object::Reference(struct_tree_id));
    let mut tagged_bytes = Vec::new();
    tagged.save_to(&mut tagged_bytes).unwrap();
    assert_eq!(arrange_pages(&[tagged_bytes.clone()], &[one_page], limits(), false, "arrangePages").unwrap_err().code, "UNSUPPORTED_CAPABILITY");
    let opted_in = arrange_pages(&[tagged_bytes], &[one_page], limits(), true, "arrangePages").unwrap();
    let arranged = Document::load_mem(&opted_in).unwrap();
    let arranged_catalog = arranged.catalog().unwrap();
    assert!(arranged_catalog.get(b"Lang").is_err());
    assert!(arranged_catalog.get(b"MarkInfo").is_err());
    assert!(arranged_catalog.get(b"StructTreeRoot").is_err());
    let arranged_page = arranged.get_object(arranged.get_pages()[&1]).unwrap().as_dict().unwrap();
    assert!(arranged_page.get(b"StructParents").is_err());
}

#[test]
fn arrangement_bounds_inherited_resources_across_pages_and_sources() {
    let mut document = source_document(&[100, 200], 90);
    let pages = document.get_pages();
    for id in pages.values() {
        document.get_dictionary_mut(*id).unwrap().remove(b"Resources");
    }
    let parent = document.get_dictionary(pages[&1]).unwrap().get(b"Parent").unwrap().as_reference().unwrap();
    document.get_dictionary_mut(parent).unwrap().set("Resources", dictionary! {
        "Properties" => dictionary! { "Example" => Object::string_literal(vec![b'x'; 32 * 1024]) },
    });
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    let mut bounded = limits();
    bounded.max_source_graph_bytes = 48 * 1024;
    let first = PageSelection { source_index: 0, from: 1, to: Some(1), parity: PageParity::All, reverse: false, rotation_degrees: 0 };
    let second = PageSelection { source_index: 1, ..first.clone() };
    let both = PageSelection { to: None, ..first.clone() };
    for (sources, selections) in [(vec![&bytes], vec![both]), (vec![&bytes, &bytes], vec![first, second])] {
        let error = arrange_pages(&sources, &selections, bounded, false, "arrangePages").unwrap_err();
        assert_eq!(error.code, "INVALID_INPUT");
        assert!(error.message.contains("selected staged graph estimate"), "{}", error.message);
        let output = arrange_pages(&sources, &selections, limits(), false, "arrangePages").unwrap();
        assert_eq!(inspect(&output, "inspect").unwrap().pages, 2);
    }
}
