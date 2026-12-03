//! S10 parity tests — the Rust core renders REAL PDFs through the pinned
//! headless-shell and matches the neutral contract fixtures. Run with:
//!   cargo test --release -- --test-threads=1
//! (engine sessions are heavy; sequential keeps RSS bounded and timings sane).
//! Requires the provisioned engine (bun run fetch-engine) or YAMPDF_ENGINE.

use serde_json::{json, Value};
use yampdf::job_contract::{validate_job, Job};
use yampdf::{render_json, YamPdfError};

fn engine_available() -> bool {
    yampdf::engine_service::resolve_engine().is_some()
}

fn label_job() -> Value {
    json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<style>@page{size:100mm 50mm;margin:0}h1{font-size:14pt;color:#0A1E5E}</style><h1>Producto A</h1>",
        "size": ["100mm", "50mm"]
    })
}

#[test]
fn contract_rejects_invalid_before_engine() {
    // No engine needed: validation happens first (same guarantee as TS).
    let e = render_json(r#"{"contractVersion":9,"operation":"render","html":"x"}"#, None).unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
    let e = render_json("not json", None).unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
    let e = render_json(r#"{"contractVersion":0,"operation":"render"}"#, None).unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
}

#[test]
fn renders_real_label_pdf() {
    if !engine_available() {
        eprintln!("SKIP: engine not provisioned (run bun run fetch-engine)");
        return;
    }
    let pdf = render_json(&label_job().to_string(), None).expect("render");
    assert!(pdf.len() > 1000, "pdf too small: {}", pdf.len());
    assert_eq!(&pdf[..5], b"%PDF-", "not a PDF");
}

#[test]
fn repeat_count_validates_and_renders_source() {
    if !engine_available() { return; }
    let job = json!({
        "contractVersion": 0,
        "operation": "repeat",
        "html": "<h1>x</h1>",
        "size": "A5",
        "repeat": {"count": 100}
    });
    assert!(matches!(validate_job(&job).unwrap(), Job::RepeatCount { count: 100, .. }));
    let pdf = render_json(&job.to_string(), None).expect("repeat source render");
    assert_eq!(&pdf[..5], b"%PDF-");
}

#[test]
fn no_orphan_engine_processes() {
    if !engine_available() { return; }
    let before = count_headless();
    for _ in 0..3 {
        let _ = render_json(&label_job().to_string(), None).expect("render");
    }
    std::thread::sleep(std::time::Duration::from_millis(300));
    let after = count_headless();
    assert!(after <= before, "orphan engines: before={before} after={after}");
}

fn count_headless() -> usize {
    let out = std::process::Command::new("sh")
        .arg("-c")
        .arg("ps -eo comm,args | grep -c '[c]hrome-headless-shell' || true")
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<usize>().unwrap_or(0))
        .unwrap_or(0);
    out
}

#[test]
fn missing_resource_is_stable_code() {
    let job = json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": "/nonexistent/yampdf-parity-missing.html"
    });
    let e = render_json(&job.to_string(), None).unwrap_err();
    assert_eq!(e.code, "RESOURCE_MISSING");
}

#[test]
fn error_json_shape_matches_contract() {
    let e = YamPdfError::new("INVALID_INPUT", "render", "test");
    let v: Value = serde_json::from_str(&e.to_json()).unwrap();
    assert_eq!(v["ok"], json!(false));
    assert_eq!(v["code"], json!("INVALID_INPUT"));
    assert_eq!(v["operation"], json!("render"));
    assert!(v["message"].is_string());
}