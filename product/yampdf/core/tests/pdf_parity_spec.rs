//! PDF-backend tests — lopdf ops vs the independent qpdf oracle, on REAL PDFs
//! rendered by the Rust core itself. No Docker on the Rust side (pure
//! in-process); the oracle (qpdf via toolbox) runs only in the TS harness.
//! cargo test --release -- --test-threads=1

use yampdf::pdf_service::{inspect, merge, merge_bytes, split};
use yampdf::render_json;
use yampdf::save_service::{save, SaveOptions};
use serde_json::json;

fn engine() -> bool { yampdf::engine_service::resolve_engine().is_some() }

fn render(html: &str, size: serde_json::Value) -> Vec<u8> {
    render_json(&json!({"contractVersion":0,"operation":"render","html":html,"size":size}).to_string(), None).expect("render")
}

#[test]
fn inspect_real_dimensions() {
    if !engine() { return; }
    let pdf = render("<style>@page{size:100mm 50mm;margin:0}</style><h1>A</h1>", json!(["100mm","50mm"]));
    let info = inspect(&pdf, "inspect").unwrap();
    assert_eq!(info.pages, 1);
    assert!((info.boxes_mm[0].0 - 100.0).abs() < 0.5, "w={}", info.boxes_mm[0].0);
    assert!((info.boxes_mm[0].1 - 50.0).abs() < 0.5, "h={}", info.boxes_mm[0].1);
    assert!(!info.encrypted);
}

#[test]
fn merge_mixed_sizes_preserves_boxes_and_order() {
    if !engine() { return; }
    let a = render("<style>@page{size:100mm 50mm;margin:0}</style><h1>label</h1>", json!(["100mm","50mm"]));
    let b = render("<style>@page{size:A4;margin:20mm}</style><h1>doc</h1>", json!("A4"));
    let merged = merge(&[a.clone(), b.clone(), a.clone()], "merge").unwrap();
    let borrowed = merge_bytes(
        &[a.as_slice(), b.as_slice(), a.as_slice()],
        "merge",
    )
    .unwrap();
    assert_eq!(borrowed, merged, "binary merge must retain path/qpdf parity");
    let info = inspect(&merged, "inspect").unwrap();
    assert_eq!(info.pages, 3);
    assert!((info.boxes_mm[0].0 - 100.0).abs() < 0.5);
    assert!((info.boxes_mm[1].0 - 210.0).abs() < 0.5);
    assert!((info.boxes_mm[2].1 - 50.0).abs() < 0.5);
    // merged output must be loadable by qpdf too (oracle checked in TS harness)
    assert_eq!(&merged[..5], b"%PDF-");
}

#[test]
fn split_one_based_ranges() {
    if !engine() { return; }
    // 3-page doc via repeat-count source rendered 3x and merged
    let p = render("<style>@page{size:A5;margin:10mm}</style><h1>x</h1>", json!("A5"));
    let doc = merge(&[p.clone(), p.clone(), p.clone()], "merge").unwrap();
    let parts = split(&doc, &["1-2".into(), "3".into()], "split").unwrap();
    assert_eq!(parts.len(), 2);
    assert_eq!(inspect(&parts[0], "inspect").unwrap().pages, 2);
    assert_eq!(inspect(&parts[1], "inspect").unwrap().pages, 1);
    let open = split(&doc, &["2-".into()], "split").unwrap();
    assert_eq!(inspect(&open[0], "inspect").unwrap().pages, 2);
    let e = split(&doc, &["0-2".into()], "split").unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
    let e = split(&doc, &["1-9".into()], "split").unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
}

#[test]
fn damaged_pdf_stable_code() {
    let e = inspect(b"%PDF-1.4\nnot really a pdf", "inspect").unwrap_err();
    assert_eq!(e.code, "PDF_INVALID");
    let e = merge(&[b"%PDF-1.7 broken".to_vec()], "merge").unwrap_err();
    assert_eq!(e.code, "PDF_INVALID");
}

#[test]
fn save_atomic_no_overwrite() {
    let dir = std::env::temp_dir().join(format!("yampdf-rs-save-{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    std::fs::create_dir_all(&dir).unwrap();
    let p = dir.join("out.pdf");
    let written = save(b"%PDF-1.4 test", p.to_str().unwrap(), &SaveOptions { overwrite: false }).unwrap();
    assert!(written.exists());
    let e = save(b"other", p.to_str().unwrap(), &SaveOptions { overwrite: false }).unwrap_err();
    assert_eq!(e.code, "IO_ERROR");
    save(b"other", p.to_str().unwrap(), &SaveOptions { overwrite: true }).unwrap();
    assert_eq!(std::fs::read(&p).unwrap(), b"other");
    let _ = std::fs::remove_dir_all(&dir);
}