//! Reproducible bulk PDF merge benchmark and small deterministic regression.
//!
//! Run the ordinary fixture with:
//! `cargo test --locked --test bulk_merge_benchmark_spec`
//! Run the 160,000-document in-memory profile with:
//! `cargo test --release --locked --test bulk_merge_benchmark_spec bulk_merge_160000_documents -- --ignored --nocapture`
//! Run the 160,000 regular-file profile with:
//! `cargo test --release --locked --test bulk_merge_benchmark_spec bulk_merge_160000_regular_files -- --ignored --nocapture`
//!
//! Both modes use the same deterministic fixture generator. The in-memory
//! profile can retain its PDF with `YAMPDF_BULK_MERGE_OUTPUT=$PWD/.cache/output.pdf`
//! (the path must be new); the regular-file profile validates and removes its
//! temporary output after qpdf and ordered geometry checks pass.

use std::{
    fs,
    path::PathBuf,
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use lopdf::{Dictionary, Document, Object, Stream};
use yampdf::pdf_service::{inspect, merge_bytes, merge_files_to_path, BulkMergeLimits};
use yampdf::save_service::{save, SaveOptions};

const SMALL_COUNT: usize = 32;
const BULK_COUNT: usize = 160_000;
const CORPUS_SEED: u64 = 0x5941_4d50_4446_0001;

fn image_bytes(index: usize) -> [u8; 12] {
    let value = (CORPUS_SEED ^ index as u64).to_le_bytes();
    [value[0], value[1], value[2], 255, value[3], value[4], value[5], 255,
     value[6], value[7], value[0], 255]
}

/// A one-page PDF with a unique point-sized page and a deterministic 2x2 RGB
/// image. Geometry uniquely encodes each index in the 160k corpus.
fn fixture(index: usize) -> Vec<u8> {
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

fn peak_rss_kib() -> Option<u64> {
    let status = std::fs::read_to_string("/proc/self/status").ok()?;
    let line = status.lines().find(|line| line.starts_with("VmHWM:"))?;
    line.split_whitespace().nth(1)?.parse().ok()
}

fn rustc_version() -> String {
    std::process::Command::new("rustc").arg("--version").output()
        .ok().filter(|out| out.status.success())
        .map(|out| String::from_utf8_lossy(&out.stdout).trim().to_owned())
        .unwrap_or_else(|| "unavailable".to_owned())
}

fn save_requested_output(bytes: &[u8]) {
    let Ok(path) = std::env::var("YAMPDF_BULK_MERGE_OUTPUT") else { return };
    let path = save(bytes, &path, &SaveOptions { overwrite: false })
        .expect("save retained merge output");
    eprintln!("retained_pdf={}", path.display());
}

fn run_profile(count: usize) -> Vec<u8> {
    let started = Instant::now();
    let generation_started = Instant::now();
    let inputs: Vec<Vec<u8>> = (0..count).map(fixture).collect();
    let generation = generation_started.elapsed();
    let input_bytes: usize = inputs.iter().map(Vec::len).sum();

    let merge_started = Instant::now();
    let merged = merge_bytes(&inputs, "bulk-merge-benchmark").expect("bulk merge");
    let merge_time = merge_started.elapsed();

    let inspect_started = Instant::now();
    let info = inspect(&merged, "bulk-merge-benchmark").expect("inspect merged output");
    let inspect_time = inspect_started.elapsed();
    assert_eq!(info.pages, count, "merged page count and input order must be complete");
    assert_eq!(info.boxes_mm.len(), count);
    for (index, (width_mm, height_mm)) in info.boxes_mm.iter().copied().enumerate() {
        let expected_width = (360 + index % 400) as f64 * 25.4 / 72.0;
        let expected_height = (420 + index / 400) as f64 * 25.4 / 72.0;
        assert!((width_mm - expected_width).abs() < 0.01, "width/order mismatch at {index}");
        assert!((height_mm - expected_height).abs() < 0.01, "height/order mismatch at {index}");
    }
    let elapsed = started.elapsed();
    eprintln!("bulk_merge_profile seed={CORPUS_SEED:#x} count={count} input_bytes={input_bytes} output_bytes={} generation_ms={} merge_ms={} inspect_ms={} elapsed_ms={} peak_rss_kib={:?} os={} arch={} rustc={}",
        merged.len(), generation.as_millis(), merge_time.as_millis(), inspect_time.as_millis(),
        elapsed.as_millis(), peak_rss_kib(), std::env::consts::OS, std::env::consts::ARCH, rustc_version());
    merged
}

#[test]
fn small_bulk_merge_is_reproducible_ordered_and_keeps_image_samples() {
    let a = fixture(7);
    assert_eq!(a, fixture(7), "same seed and index must produce byte-identical input");
    let merged = run_profile(SMALL_COUNT);
    let doc = Document::load_mem(&merged).expect("load merged image fixture");
    for index in [0, SMALL_COUNT - 1] {
        let page_id = *doc.get_pages().get(&((index + 1) as u32)).expect("ordered page number");
        let page = doc.get_object(page_id).unwrap().as_dict().unwrap();
        let resources = page.get(b"Resources").unwrap().as_dict().unwrap();
        let xobjects = resources.get(b"XObject").unwrap().as_dict().unwrap();
        let image_id = xobjects.get(b"Im0").unwrap().as_reference().unwrap();
        let image = doc.get_object(image_id).unwrap().as_stream().unwrap();
        assert_eq!(image.decompressed_content().unwrap(), image_bytes(index), "image bytes survive merge");
    }
}

#[test]
#[ignore = "opt-in 160,000-document benchmark; requires substantial RAM and time"]
fn bulk_merge_160000_documents() {
    save_requested_output(&run_profile(BULK_COUNT));
}

fn benchmark_directory() -> PathBuf {
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
    let directory = std::env::temp_dir().join(format!("yampdf-bulk-file-profile-{}-{stamp:x}", std::process::id()));
    fs::create_dir(&directory).expect("create benchmark directory");
    directory
}

fn run_file_profile(count: usize) {
    let started = Instant::now();
    let directory = benchmark_directory();
    let inputs_dir = directory.join("inputs");
    fs::create_dir(&inputs_dir).expect("create input directory");
    let mut inputs = Vec::with_capacity(count);
    let mut input_bytes = 0_u64;
    let generation_started = Instant::now();
    for index in 0..count {
        let path = inputs_dir.join(format!("{index:06}.pdf"));
        let bytes = fixture(index);
        input_bytes += bytes.len() as u64;
        fs::write(&path, bytes).expect("write deterministic fixture");
        inputs.push(path);
    }
    let generation = generation_started.elapsed();

    let output = directory.join("merged.pdf");
    let limits = BulkMergeLimits::conservative(
        count,
        4096,
        1024 * 1024 * 1024,
        1_000_000,
        count,
        1024 * 1024 * 1024,
        16_000_000,
        1024 * 1024,
        64 * 1024,
    );
    let merge_started = Instant::now();
    merge_files_to_path(&inputs, &output, false, limits, &std::sync::atomic::AtomicBool::new(false))
        .expect("file-backed merge");
    let merge = merge_started.elapsed();
    let output_bytes = fs::metadata(&output).expect("output metadata").len();
    // Capture the merge RSS before independent structural verification loads the output.
    let peak = peak_rss_kib();

    let document = Document::load(&output).expect("load merged output for geometry verification");
    let pages = document.get_pages();
    assert_eq!(pages.len(), count, "merged page count");
    for (index, page_id) in pages.values().copied().enumerate() {
        let page = document.get_object(page_id).unwrap().as_dict().unwrap();
        let media = page.get(b"MediaBox").unwrap().as_array().unwrap();
        assert_eq!(media[2].as_i64().unwrap(), (360 + index % 400) as i64, "width/order mismatch at {index}");
        assert_eq!(media[3].as_i64().unwrap(), (420 + index / 400) as i64, "height/order mismatch at {index}");
    }

    let mount = format!("{}:/scratch:ro", directory.display());
    let checked = std::process::Command::new("docker").args([
        "run", "--rm", "--network", "none", "-v", &mount, "-w", "/scratch", "yampdf-toolbox",
        "qpdf", "--check", "merged.pdf",
    ]).output().expect("run toolbox qpdf --check");
    assert!(checked.status.success(), "qpdf --check: {}", String::from_utf8_lossy(&checked.stderr));
    let pages = std::process::Command::new("docker").args([
        "run", "--rm", "--network", "none", "-v", &mount, "-w", "/scratch", "yampdf-toolbox",
        "qpdf", "--show-npages", "merged.pdf",
    ]).output().expect("run toolbox qpdf --show-npages");
    assert!(pages.status.success(), "qpdf page count: {}", String::from_utf8_lossy(&pages.stderr));
    assert_eq!(String::from_utf8_lossy(&pages.stdout).trim(), count.to_string());

    eprintln!("bulk_file_merge_profile seed={CORPUS_SEED:#x} count={count} input_bytes={input_bytes} output_bytes={output_bytes} generation_ms={} merge_ms={} elapsed_ms={} peak_rss_kib={peak:?} os={} arch={} rustc={}",
        generation.as_millis(), merge.as_millis(), started.elapsed().as_millis(),
        std::env::consts::OS, std::env::consts::ARCH, rustc_version());
    fs::remove_dir_all(directory).expect("remove benchmark files");
}

#[test]
#[ignore = "opt-in 160,000 regular-file benchmark; shares the deterministic S1 fixture generator"]
fn bulk_merge_160000_regular_files() {
    run_file_profile(BULK_COUNT);
}
