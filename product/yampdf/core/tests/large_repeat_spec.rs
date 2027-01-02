//! Production file-backed repeat, including opt-in 200,000 copies of a
//! generated two-page source. The large case uses the project toolbox qpdf.

use lopdf::{Dictionary, Document, Object, ObjectId, Stream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use std::{fs, thread};
use yampdf::pdf_service::{LargeRepeatLimits, repeat_to_path};

const LARGE_COPIES: usize = 200_000;
const PAGE_GEOMETRIES: [(i64, i64); 2] = [(234, 345), (432, 543)];
static NEXT_TEMP_DIRECTORY_ID: AtomicU64 = AtomicU64::new(0);

struct TempDirectory(PathBuf);

impl TempDirectory {
    fn new() -> Self {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let sequence = NEXT_TEMP_DIRECTORY_ID.fetch_add(1, Ordering::Relaxed);
        let directory = std::env::temp_dir().join(format!(
            "yampdf-large-repeat-{}-{stamp:x}-{sequence:x}", std::process::id(),
        ));
        fs::create_dir(&directory).unwrap();
        Self(directory)
    }

    fn output(&self) -> PathBuf {
        self.0.join("repeat.pdf")
    }

    fn scratch_bytes(&self) -> u64 {
        fs::read_dir(&self.0).unwrap().filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().starts_with(".yampdf-bulk-"))
            .filter_map(|entry| entry.path().join("out.pdf").metadata().ok())
            .map(|metadata| metadata.len()).sum()
    }

    fn assert_no_scratch(&self) {
        assert!(fs::read_dir(&self.0).unwrap().all(|entry| {
            entry.unwrap().file_name() == "repeat.pdf"
        }));
    }
}

impl Drop for TempDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn name(value: &[u8]) -> Object {
    Object::Name(value.to_vec())
}

fn reader_box(width: i64, height: i64) -> Object {
    Object::Array(vec![0.into(), 0.into(), width.into(), height.into()])
}

fn fixture(with_links: bool) -> Vec<u8> {
    let mut document = Document::with_version("1.4");
    let root = document.new_object_id();
    let pages = [document.new_object_id(), document.new_object_id()];
    let resources = document.add_object(Dictionary::new());
    let descriptions: [&[u8]; 2] = [b"q 0 g 18 18 42 57 re f Q", b"q 0 g 28 28 63 71 re f Q"];
    for (index, id) in pages.iter().copied().enumerate() {
        let contents = document.add_object(Stream::new(Dictionary::new(), descriptions[index].to_vec()));
        let mut page = Dictionary::from_iter([
            ("Type", name(b"Page")),
            ("Parent", Object::Reference(root)),
            ("Contents", Object::Reference(contents)),
        ]);
        if index == 0 {
            page.set("CropBox", reader_box(220, 320));
            page.set("Rotate", 90);
            page.set("UserUnit", 2);
        } else {
            page.set("MediaBox", reader_box(PAGE_GEOMETRIES[1].0, PAGE_GEOMETRIES[1].1));
        }
        if with_links {
            let mut annotation = Dictionary::from_iter([
                ("Type", name(b"Annot")),
                ("Subtype", name(b"Link")),
                ("P", Object::Reference(id)),
                ("Rect", Object::Array(vec![10.into(), 10.into(), 100.into(), 45.into()])),
            ]);
            if index == 0 {
                annotation.set("Dest", Object::Array(vec![Object::Reference(pages[1]), name(b"Fit")]));
            } else {
                annotation.set("A", Dictionary::from_iter([
                    ("S", name(b"URI")),
                    ("URI", Object::string_literal("https://example.test/")),
                ]));
            }
            let annotation_id = document.add_object(annotation);
            page.set("Annots", Object::Array(vec![Object::Reference(annotation_id)]));
        }
        document.objects.insert(id, Object::Dictionary(page));
    }
    document.objects.insert(root, Object::Dictionary(Dictionary::from_iter([
        ("Type", name(b"Pages")),
        ("Kids", Object::Array(pages.into_iter().map(Object::Reference).collect())),
        ("Count", Object::Integer(2)),
        ("MediaBox", reader_box(PAGE_GEOMETRIES[0].0, PAGE_GEOMETRIES[0].1)),
        ("Resources", Object::Reference(resources)),
    ])));
    let catalog = document.add_object(Dictionary::from_iter([
        ("Type", name(b"Catalog")),
        ("Pages", Object::Reference(root)),
        ("Version", name(b"1.7")),
    ]));
    document.trailer.set("Root", Object::Reference(catalog));
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    bytes
}

fn page(document: &Document, id: ObjectId) -> &Dictionary {
    document.get_object(id).unwrap().as_dict().unwrap()
}

fn validate_tree(document: &Document, id: ObjectId, parent: Option<ObjectId>) -> usize {
    let element = page(document, id);
    assert_eq!(element.get(b"Parent").and_then(Object::as_reference).ok(), parent);
    if element.get(b"Type").unwrap().as_name().unwrap() == b"Page" {
        return 1;
    }
    let kids = element.get(b"Kids").unwrap().as_array().unwrap();
    assert!(!kids.is_empty() && kids.len() <= 128);
    let count = kids.iter().map(|kid| validate_tree(
        document, kid.as_reference().unwrap(), Some(id),
    )).sum::<usize>();
    assert_eq!(element.get(b"Count").unwrap().as_i64().unwrap(), count as i64);
    count
}

#[test]
fn copies_keep_sequence_inherited_geometry_shared_resources_and_local_links() {
    // Cross both a page-tree leaf boundary and a document-copy boundary.
    let directory = TempDirectory::new();
    let result = repeat_to_path(
        &fixture(true), 70, &directory.output(), false, LargeRepeatLimits::default(), &AtomicBool::new(false),
    ).unwrap();
    assert_eq!(result.pages, 140);
    assert_eq!(result.source_boxes_mm.iter().map(|run|
        (run.width_mm, run.height_mm, run.pages)
    ).collect::<Vec<_>>(), vec![
        (225.778, 155.222, 1),
        (152.4, 191.558, 1),
    ]);
    assert!(result.source_boxes_complete);
    assert_eq!(result.annotation_objects, 140);
    assert_eq!(result.shared_objects, 3, "the two contents and resources are written once");
    assert_eq!(result.page_tree_nodes, 3);
    assert_eq!(result.output_bytes, result.path.metadata().unwrap().len());
    let document = Document::load(&result.path).unwrap();
    assert_eq!(document.version, "1.7");
    let root = document.catalog().unwrap().get(b"Pages").unwrap().as_reference().unwrap();
    assert_eq!(validate_tree(&document, root, None), result.pages);
    let ordered: Vec<_> = document.get_pages().into_values().collect();
    let mut contents = [None; 2];
    let mut resources = None;
    for (index, id) in ordered.iter().copied().enumerate() {
        let element = page(&document, id);
        let slot = index % 2;
        let (width, height) = PAGE_GEOMETRIES[slot];
        assert_eq!(element.get(b"MediaBox").unwrap(), &reader_box(width, height));
        let content = element.get(b"Contents").unwrap().as_reference().unwrap();
        assert_eq!(*contents[slot].get_or_insert(content), content);
        let resource = element.get(b"Resources").unwrap().as_reference().unwrap();
        assert_eq!(*resources.get_or_insert(resource), resource);
        let annotation_id = element.get(b"Annots").unwrap().as_array().unwrap()[0].as_reference().unwrap();
        let link = page(&document, annotation_id);
        assert_eq!(link.get(b"P").unwrap().as_reference().unwrap(), id);
        if slot == 0 {
            assert_eq!(element.get(b"Rotate").unwrap().as_i64().unwrap(), 90);
            assert_eq!(element.get(b"UserUnit").unwrap().as_i64().unwrap(), 2);
            assert_eq!(element.get(b"CropBox").unwrap(), &reader_box(220, 320));
            let dest = link.get(b"Dest").unwrap().as_array().unwrap();
            assert_eq!(dest[0].as_reference().unwrap(), ordered[index + 1]);
        } else {
            let action = link.get(b"A").unwrap().as_dict().unwrap();
            assert_eq!(action.get(b"URI").unwrap().as_str().unwrap(), b"https://example.test/");
        }
    }
    assert_ne!(contents[0], contents[1]);
    directory.assert_no_scratch();
}

#[test]
fn invalid_inputs_and_each_output_budget_leave_existing_destination_untouched() {
    let directory = TempDirectory::new();
    let output = directory.output();
    let previous = b"previous output";
    fs::write(&output, previous).unwrap();
    let source = fixture(false);
    let cancelled = AtomicBool::new(false);
    let defaults = LargeRepeatLimits::default();
    for (bytes, count, limits, diagnostic) in [
        (source.as_slice(), 0, defaults, "INVALID_INPUT"),
        (b"not a PDF".as_slice(), 12, defaults, "PDF_INVALID"),
        (source.as_slice(), usize::MAX, defaults, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_pages: 3, ..defaults }, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_objects: 8, ..defaults }, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_xref_bytes: 64, ..defaults }, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_source_bytes: 16, ..defaults }, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_source_graph_bytes: 16, ..defaults }, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_output_bytes: 32, ..defaults }, "INVALID_INPUT"),
        (source.as_slice(), 2, LargeRepeatLimits { max_duration: Duration::ZERO, ..defaults }, "CANCELLED"),
    ] {
        let error = repeat_to_path(bytes, count, &output, true, limits, &cancelled).unwrap_err();
        assert_eq!(error.code, diagnostic, "{}", error.message);
        assert_eq!(fs::read(&output).unwrap(), previous);
        directory.assert_no_scratch();
    }
    let refusal = repeat_to_path(&source, 2, &output, false, defaults, &cancelled).unwrap_err();
    assert_eq!(refusal.code, "IO_ERROR");
    assert_eq!(fs::read(&output).unwrap(), previous);
}

#[test]
fn a_direct_goto_action_targets_the_same_copy() {
    let directory = TempDirectory::new();
    let mut source = Document::load_mem(&fixture(true)).unwrap();
    let linked: Vec<_> = source.get_pages().into_values().collect();
    let annotation = page(&source, linked[0]).get(b"Annots").unwrap()
        .as_array().unwrap()[0].as_reference().unwrap();
    let link = source.get_object_mut(annotation).unwrap().as_dict_mut().unwrap();
    let destination = link.remove(b"Dest").unwrap();
    link.set("A", Dictionary::from_iter([
        ("S", name(b"GoTo")),
        ("D", destination),
    ]));
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();
    let result = repeat_to_path(
        &bytes, 3, &directory.output(), false, LargeRepeatLimits::default(), &AtomicBool::new(false),
    ).unwrap();
    let buffered = yampdf::pdf_service::repeat(&bytes, 3, "repeat").unwrap();
    for published in [Document::load(&result.path).unwrap(), Document::load_mem(&buffered).unwrap()] {
        let pages: Vec<_> = published.get_pages().into_values().collect();
        for pair in pages.chunks_exact(2) {
            let annotation = page(&published, pair[0]).get(b"Annots").unwrap()
                .as_array().unwrap()[0].as_reference().unwrap();
            let action = page(&published, annotation).get(b"A").unwrap().as_dict().unwrap();
            let destination = action.get(b"D").unwrap().as_array().unwrap();
            assert_eq!(destination[0].as_reference().unwrap(), pair[1]);
        }
    }
}

fn source_with_destination(
    add_destination: impl FnOnce(&mut Document, ObjectId, Object) -> Object,
) -> Vec<u8> {
    let mut source = Document::load_mem(&fixture(true)).unwrap();
    let pages: Vec<_> = source.get_pages().into_values().collect();
    let link = page(&source, pages[0]).get(b"Annots").unwrap()
        .as_array().unwrap()[0].as_reference().unwrap();
    let mode = vec![name(b"XYZ"), 11.into(), Object::Null, Object::Real(1.25)];
    let target = Object::Array([vec![Object::Reference(pages[1])], mode].concat());
    let root = source.trailer.get(b"Root").unwrap().as_reference().unwrap();
    let destination = add_destination(&mut source, root, target);
    source.get_object_mut(link).unwrap().as_dict_mut().unwrap().set("Dest", destination);
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();
    bytes
}

fn assert_copy_destinations(published: Document, copies: usize) {
    let pages: Vec<_> = published.get_pages().into_values().collect();
    assert_eq!(pages.len(), 2 * copies);
    let contents = |id| page(&published, id).get(b"Contents").unwrap().clone();
    assert_eq!(contents(pages[0]), contents(pages[2]));
    assert_eq!(contents(pages[1]), contents(pages[3]));
    let mut annotations = std::collections::BTreeSet::new();
    for pair in pages.chunks_exact(2) {
        let local = |owner| {
            page(&published, owner).get(b"Annots").unwrap().as_array().unwrap()[0]
                .as_reference().unwrap()
        };
        let local_id = local(pair[0]);
        let remote_id = local(pair[1]);
        assert!(annotations.insert(local_id) && annotations.insert(remote_id));
        let link = page(&published, local_id);
        assert_eq!(link.get(b"P").unwrap().as_reference().unwrap(), pair[0]);
        assert_eq!(link.get(b"Dest").unwrap().as_array().unwrap(), &[
            Object::Reference(pair[1]), name(b"XYZ"), 11.into(), Object::Null, Object::Real(1.25),
        ]);
        let link = page(&published, remote_id);
        assert_eq!(link.get(b"P").unwrap().as_reference().unwrap(), pair[1]);
        let action = link.get(b"A").unwrap().as_dict().unwrap();
        assert_eq!(action.get(b"S").unwrap().as_name().unwrap(), b"URI");
        assert_eq!(action.get(b"URI").unwrap().as_str().unwrap(), b"https://example.test/");
    }
}

#[test]
fn legacy_nested_and_indirect_destinations_follow_their_own_copy() {
    let legacy = source_with_destination(|document, root, target| {
        let destinations = document.add_object(Dictionary::from_iter([("details", target)]));
        document.get_object_mut(root).unwrap().as_dict_mut().unwrap()
            .set("Dests", Object::Reference(destinations));
        name(b"details")
    });
    let nested = source_with_destination(|document, root, target| {
        let details = Object::string_literal("details");
        let target = document.add_object(target);
        let description = document.add_object(Dictionary::from_iter([("D", Object::Reference(target))]));
        let leaf = document.add_object(Dictionary::from_iter([
            ("Names", Object::Array(vec![details.clone(), Object::Reference(description)])),
        ]));
        let subtree = document.add_object(Dictionary::from_iter([
            ("Kids", Object::Array(vec![Object::Reference(leaf)])),
        ]));
        let root_dict = document.get_object_mut(root).unwrap().as_dict_mut().unwrap();
        root_dict.set("Names", Dictionary::from_iter([
            ("Dests", Dictionary::from_iter([("Kids", Object::Array(vec![Object::Reference(subtree)]))]).into()),
        ]));
        details
    });
    let indirect = source_with_destination(|document, _, target| {
        Object::Reference(document.add_object(target))
    });
    for source in [legacy, nested, indirect] {
        let buffered = yampdf::pdf_service::repeat(&source, 2, "repeat").unwrap();
        assert_copy_destinations(Document::load_mem(&buffered).unwrap(), 2);
        let directory = TempDirectory::new();
        let result = repeat_to_path(
            &source, 2, &directory.output(), false, LargeRepeatLimits::default(), &AtomicBool::new(false),
        ).unwrap();
        assert_eq!(result.annotation_objects, 4);
        assert_copy_destinations(Document::load(result.path).unwrap(), 2);
    }
}

#[test]
fn missing_cyclic_and_detached_destinations_keep_previous_output() {
    let missing = source_with_destination(|_, _, _| name(b"unknown"));
    let cycle = source_with_destination(|document, root, _| {
        let tree = document.new_object_id();
        document.objects.insert(tree, Dictionary::from_iter([
            ("Kids", Object::Array(vec![Object::Reference(tree)])),
        ]).into());
        document.get_object_mut(root).unwrap().as_dict_mut().unwrap().set("Names",
            Dictionary::from_iter([("Dests", Object::Reference(tree))]));
        Object::string_literal("details")
    });
    let detached = source_with_destination(|document, _, mut destination| {
        let mut orphan = Dictionary::new();
        orphan.set("Type", name(b"Page"));
        destination.as_array_mut().unwrap()[0] = Object::Reference(document.add_object(orphan));
        destination
    });
    for source in [missing, cycle, detached] {
        assert_destination_refused(&source, "PDF_INVALID", "");
    }
}

fn assert_destination_refused(source: &[u8], code: &str, detail: &str) {
    let directory = TempDirectory::new();
    let output = directory.output();
    let prior = fixture(false);
    fs::write(&output, &prior).unwrap();
    let buffered = yampdf::pdf_service::repeat(source, 2, "repeat").unwrap_err();
    let file = repeat_to_path(
        source, 2, &output, true, LargeRepeatLimits::default(), &AtomicBool::new(false),
    ).unwrap_err();
    for error in [buffered, file] {
        assert_eq!(error.code, code, "{error:?}");
        assert!(error.message.contains(detail), "{error:?}");
    }
    assert_eq!(fs::read(output).unwrap(), prior);
    directory.assert_no_scratch();
}

fn name_tree_source(make_tree: impl FnOnce(Object) -> Dictionary) -> Vec<u8> {
    source_with_destination(|document, root, target| {
        let target = Object::Reference(document.add_object(target));
        let tree = document.add_object(make_tree(target));
        document.get_object_mut(root).unwrap().as_dict_mut().unwrap().set("Names",
            Dictionary::from_iter([("Dests", Object::Reference(tree))]));
        Object::string_literal("details")
    })
}

fn name_tree_leaf(entries: impl IntoIterator<Item = Object>) -> Object {
    Dictionary::from_iter([("Names", Object::Array(entries.into_iter().collect()))]).into()
}

fn generated_names(start: usize, count: usize, width: usize, target: &Object) -> impl Iterator<Item = Object> + '_ {
    (start..start + count).flat_map(move |index| {
        let mut key = format!("key{index:08}").into_bytes();
        key.resize(width, b'x');
        [Object::string_literal(key), target.clone()]
    })
}

#[test]
fn destination_tree_limits_are_cumulative_and_keep_previous_output() {
    let nodes = name_tree_source(|_| {
        let branches = (0..2).map(|_| {
            let leaves = (0..8_200).map(|_| name_tree_leaf([])).collect();
            Object::Dictionary(Dictionary::from_iter([("Kids", Object::Array(leaves))]))
        }).collect();
        Dictionary::from_iter([("Kids", Object::Array(branches))])
    });
    let entries = name_tree_source(|target| {
        let leaves = (0..2).map(|branch| name_tree_leaf(generated_names(branch * 32_769, 32_769, 16, &target))).collect();
        Dictionary::from_iter([("Kids", Object::Array(leaves))])
    });
    let bytes = name_tree_source(|target| {
        let leaves = (0..2).map(|branch| name_tree_leaf(generated_names(branch * 550, 550, 4096, &target))).collect();
        Dictionary::from_iter([("Kids", Object::Array(leaves))])
    });
    let oversized_name = name_tree_source(|target| {
        let key = Object::string_literal(vec![b'x'; 4097]);
        Dictionary::from_iter([("Names", Object::Array(vec![key, target]))])
    });
    for (source, scope) in [
        (nodes, "destination name tree node limit"),
        (entries, "destination name tree entry limit"),
        (bytes, "destination name tree aggregate key byte limit"),
        (oversized_name, "individual destination name byte limit"),
    ] {
        assert_destination_refused(&source, "INVALID_INPUT", scope);
    }
}

#[test]
fn a_large_valid_destination_tree_preserves_file_and_buffered_repeat() {
    let source = name_tree_source(|target| {
        let names = [Object::string_literal("details"), target.clone()].into_iter()
            .chain(generated_names(0, 32_768, 16, &target)).collect();
        Dictionary::from_iter([("Names", Object::Array(names))])
    });
    let copies = 128;
    let buffered = yampdf::pdf_service::repeat(&source, copies, "repeat").unwrap();
    assert_copy_destinations(Document::load_mem(&buffered).unwrap(), copies);
    let directory = TempDirectory::new();
    let result = repeat_to_path(
        &source, copies, &directory.output(), false, LargeRepeatLimits::default(), &AtomicBool::new(false),
    ).unwrap();
    assert_eq!(result.annotation_objects, 2 * copies);
    assert_copy_destinations(Document::load(result.path).unwrap(), copies);
    directory.assert_no_scratch();
}

#[test]
fn buffered_repeat_preserves_an_external_action_chain_without_local_destinations() {
    let mut source = Document::load_mem(&fixture(true)).unwrap();
    let source_id = *source.get_pages().values().nth(1).unwrap();
    let link_id = page(&source, source_id).get(b"Annots").unwrap()
        .as_array().unwrap()[0].as_reference().unwrap();
    let action = source.get_object_mut(link_id).unwrap().as_dict_mut().unwrap()
        .get_mut(b"A").unwrap().as_dict_mut().unwrap();
    action.set("Next", Dictionary::from_iter([
        ("S", name(b"GoToR")),
        ("F", Object::string_literal("other.pdf")),
        ("D", Object::Array(vec![0.into(), name(b"Fit")])),
    ]));
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();
    let repeated = yampdf::pdf_service::repeat(&bytes, 2, "repeat").unwrap();
    let published = Document::load_mem(&repeated).unwrap();
    for owner in published.get_pages().into_values().skip(1).step_by(2) {
        let link = page(&published, owner).get(b"Annots").unwrap()
            .as_array().unwrap()[0].as_reference().unwrap();
        let action = page(&published, link).get(b"A").unwrap().as_dict().unwrap();
        let next = action.get(b"Next").unwrap().as_dict().unwrap();
        assert_eq!(next.get(b"S").unwrap().as_name().unwrap(), b"GoToR");
        assert_eq!(next.get(b"D").unwrap().as_array().unwrap()[0], Object::Integer(0));
    }
}

#[test]
fn an_unsupported_link_is_a_typed_refusal_and_never_partly_publishes() {
    let directory = TempDirectory::new();
    let mut source = Document::load_mem(&fixture(true)).unwrap();
    let id = *source.get_pages().values().next().unwrap();
    let ann = page(&source, id).get(b"Annots").unwrap().as_array().unwrap()[0].as_reference().unwrap();
    source.get_object_mut(ann).unwrap().as_dict_mut().unwrap().set("Subtype", name(b"Text"));
    let mut bytes = Vec::new();
    source.save_to(&mut bytes).unwrap();
    let output = directory.output();
    let refusal = repeat_to_path(&bytes, 10, &output, false, LargeRepeatLimits::default(), &AtomicBool::new(false)).unwrap_err();
    assert_eq!(refusal.code, "UNSUPPORTED_CAPABILITY");
    assert!(!output.exists());
    directory.assert_no_scratch();
}

fn wait_for_stage(directory: &TempDirectory) -> bool {
    let deadline = Instant::now() + Duration::from_secs(30);
    while Instant::now() < deadline {
        if directory.scratch_bytes() > 0 {
            return true;
        }
        thread::sleep(Duration::from_millis(1));
    }
    false
}

#[test]
fn cancellation_after_writing_staged_bytes_leaves_previous_pdf() {
    let directory = TempDirectory::new();
    let output = directory.output();
    let previous = fixture(false);
    fs::write(&output, &previous).unwrap();
    let cancel = AtomicBool::new(false);
    let outcome = thread::scope(|scope| {
        let running = scope.spawn(|| repeat_to_path(
            &previous, LARGE_COPIES, &output, true, LargeRepeatLimits::default(), &cancel,
        ));
        let observed = wait_for_stage(&directory);
        cancel.store(true, Ordering::Relaxed);
        (observed, running.join().unwrap())
    });
    assert!(outcome.0, "observed staged bytes before cancelling");
    assert_eq!(outcome.1.unwrap_err().code, "CANCELLED");
    assert_eq!(fs::read(&output).unwrap(), previous);
    directory.assert_no_scratch();
}

#[test]
fn exclusive_publish_preserves_an_output_created_after_staging_began() {
    let directory = TempDirectory::new();
    let output = directory.output();
    let bytes = fixture(false);
    let cancel = AtomicBool::new(false);
    let winner = b"concurrent publisher";
    let outcome = thread::scope(|scope| {
        let running = scope.spawn(|| repeat_to_path(
            &bytes, LARGE_COPIES, &output, false, LargeRepeatLimits::default(), &cancel,
        ));
        let observed = wait_for_stage(&directory);
        if observed {
            fs::write(&output, winner).unwrap();
        } else {
            cancel.store(true, Ordering::Relaxed);
        }
        (observed, running.join().unwrap())
    });
    assert!(outcome.0, "observed staged bytes before the competing publisher");
    assert_eq!(outcome.1.unwrap_err().code, "IO_ERROR");
    assert_eq!(fs::read(&output).unwrap(), winner);
    directory.assert_no_scratch();
}

fn peak_rss_kib() -> Option<u64> {
    fs::read_to_string("/proc/self/status").ok()?.lines()
        .find(|line| line.starts_with("VmHWM:"))?.split_whitespace().nth(1)?.parse().ok()
}

fn qpdf(directory: &Path) -> Command {
    let mount = format!("{}:/scratch:ro", directory.display());
    let mut process = Command::new("/usr/bin/docker");
    process.args(["run", "--rm", "--pull=never", "--network", "none", "-v", &mount,
        "-w", "/scratch", "yampdf-toolbox", "qpdf"]);
    process
}

fn assert_qpdf_page_order(directory: &Path, expected_pages: usize) {
    // Verification is deliberately after capturing the writer RSS. Let qpdf
    // finish before asserting so an invalid fixture cannot strand its process.
    let proof = qpdf(directory).args(["--show-pages", "repeat.pdf"]).output().unwrap();
    assert!(proof.status.success(), "qpdf --show-pages: {}", String::from_utf8_lossy(&proof.stderr));
    let stdout = String::from_utf8(proof.stdout).unwrap();
    let mut page_count = 0;
    let mut content_count = 0;
    let mut sources = [None, None];
    for line in stdout.lines() {
        if let Some(page) = line.strip_prefix("page ") {
            let ordinal = page.split_once(':').unwrap().0.parse::<usize>().unwrap();
            page_count += 1;
            assert_eq!(ordinal, page_count);
        } else if let Some(object) = line.trim().strip_suffix(" 0 R") {
            let object_id = object.parse::<u32>().unwrap();
            let slot = content_count % 2;
            let stored = sources[slot].get_or_insert(object_id);
            assert_eq!(*stored, object_id, "visible content order at page {page_count}");
            content_count += 1;
        }
    }
    assert_eq!(page_count, expected_pages);
    assert_eq!(content_count, expected_pages);
    assert_ne!(sources[0], sources[1]);
}

#[test]
#[ignore = "opt-in 400,000-page correctness and resource proof with toolbox qpdf"]
fn writes_200000_exact_two_page_copies_with_bounded_scratch_and_qpdf() {
    let directory = TempDirectory::new();
    let source = fixture(false);
    let peak_scratch = AtomicU64::new(0);
    let done = AtomicBool::new(false);
    let started = Instant::now();
    let (result, elapsed, rss) = thread::scope(|scope| {
        scope.spawn(|| {
            while !done.load(Ordering::Relaxed) {
                peak_scratch.fetch_max(directory.scratch_bytes(), Ordering::Relaxed);
                thread::sleep(Duration::from_millis(1));
            }
        });
        let result = repeat_to_path(
            &source, LARGE_COPIES, &directory.output(), false, LargeRepeatLimits::default(), &AtomicBool::new(false),
        );
        done.store(true, Ordering::Relaxed);
        (result.unwrap(), started.elapsed(), peak_rss_kib())
    });
    let scratch = peak_scratch.load(Ordering::Relaxed);
    assert_eq!(result.pages, 400_000);
    assert_eq!(result.shared_objects, 3);
    assert_eq!(result.annotation_objects, 0);
    assert!(scratch > 0 && scratch <= result.output_bytes);
    assert!(result.xref_bytes < 8 * 1024 * 1024);
    if cfg!(target_os = "linux") {
        assert!(rss.unwrap() < 128 * 1024, "writer RSS high water was {rss:?} KiB");
    }
    directory.assert_no_scratch();

    for argument in ["--check", "--show-npages"] {
        let proof = qpdf(&directory.0).args([argument, "repeat.pdf"]).output().unwrap();
        assert!(proof.status.success(), "qpdf {argument}: {}", String::from_utf8_lossy(&proof.stderr));
        eprintln!("qpdf {argument}: {}", String::from_utf8_lossy(&proof.stdout).trim());
        if argument == "--show-npages" {
            assert_eq!(String::from_utf8_lossy(&proof.stdout).trim(), "400000");
        }
    }
    assert_qpdf_page_order(&directory.0, result.pages);
    eprintln!(
        "large_repeat_profile copies={LARGE_COPIES} pages={} shared_objects={} page_tree_nodes={} output_bytes={} xref_bytes={} observed_peak_scratch_bytes={scratch} elapsed_ms={} writer_peak_rss_kib={rss:?} os={} arch={}",
        result.pages, result.shared_objects, result.page_tree_nodes, result.output_bytes,
        result.xref_bytes, elapsed.as_millis(), std::env::consts::OS, std::env::consts::ARCH,
    );
}
