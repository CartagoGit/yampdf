//! S11 planner parity — Rust execute() vs the TS oracle semantics on real
//! renders: batch concat, repeat-count duplication without per-item engine
//! work, session recycle, Sass via toolbox, stable errors before engine.
//! cargo test --release -- --test-threads=1

use serde_json::json;
use yampdf::pdf_service::inspect;
use yampdf::planner_service::{execute, PlannerOptions};

fn engine() -> bool { yampdf::engine_service::resolve_engine().is_some() }
fn opts() -> PlannerOptions { PlannerOptions::default() }

#[test]
fn invalid_before_engine() {
    let e = execute(&json!({"contractVersion":0,"operation":"render"}), &opts()).unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
    let e = execute(&json!({"contractVersion":0,"operation":"renderBatch","documents":[]}), &opts()).unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
}

#[test]
fn batch_concat_order_and_sizes() {
    if !engine() { return; }
    let job = json!({
        "contractVersion": 0, "operation": "renderBatch",
        "documents": [
            {"contractVersion":0,"operation":"render","html":"<style>@page{size:100mm 50mm;margin:0}</style><h1>a</h1>","size":["100mm","50mm"]},
            {"contractVersion":0,"operation":"render","html":"<style>@page{size:A4;margin:20mm}</style><h1>b</h1>","size":"A4"}
        ]
    });
    let pdf = execute(&job, &opts()).unwrap();
    let info = inspect(&pdf, "inspect").unwrap();
    assert_eq!(info.pages, 2);
    assert!((info.boxes_mm[0].0 - 100.0).abs() < 0.5);
    assert!((info.boxes_mm[1].0 - 210.0).abs() < 0.5);
}

#[test]
fn repeat_count_duplicates_without_per_item_render() {
    if !engine() { return; }
    let job = json!({
        "contractVersion":0,"operation":"repeat",
        "html":"<style>@page{size:100mm 50mm;margin:0}</style><h1>x</h1>",
        "size":["100mm","50mm"],
        "repeat":{"count":50}
    });
    let t0 = std::time::Instant::now();
    let pdf = execute(&job, &opts()).unwrap();
    let ms = t0.elapsed().as_millis();
    let info = inspect(&pdf, "inspect").unwrap();
    assert_eq!(info.pages, 50);
    // one render (~0.2-2s) + in-process dup; 50 engine renders would take >10s
    assert!(ms < 8000, "repeat took {ms}ms — per-item engine work suspected");
}

#[test]
fn recycle_every_honored() {
    if !engine() { return; }
    let doc = json!({"contractVersion":0,"operation":"render","html":"<h1>r</h1>","size":"A5"});
    let job = json!({"contractVersion":0,"operation":"renderBatch","recycleEvery":1,"documents":[doc,doc,doc]});
    let pdf = execute(&job, &opts()).unwrap();
    assert_eq!(inspect(&pdf, "inspect").unwrap().pages, 3);
    // zero orphans after session recycling
    let out = std::process::Command::new("sh").arg("-c")
        .arg("ps -eo args | grep '[c]hrome-headless-shell.*yampdf-rs' | wc -l").output().unwrap();
    assert_eq!(String::from_utf8_lossy(&out.stdout).trim(), "0");
}

#[test]
fn scss_compiles_via_toolbox() {
    if !engine() { return; }
    // requires the toolbox image (docker); skip honestly when absent
    let docker = std::process::Command::new("/usr/bin/docker").arg("image").arg("inspect").arg("yampdf-toolbox")
        .output().map(|o| o.status.success()).unwrap_or(false);
    if !docker { eprintln!("SKIP scss: toolbox image absent"); return; }
    let job = json!({
        "contractVersion":0,"operation":"render",
        "html":"<h1>styled</h1>",
        "styles":[{"type":"scss","content":"$c: #0A1E5E; h1 { color: $c; font-size: 14pt }"}],
        "size":"A5"
    });
    let pdf = execute(&job, &opts()).unwrap();
    assert_eq!(&pdf[..5], b"%PDF-");
}

#[test]
fn bad_scss_is_compile_failed() {
    let docker = std::process::Command::new("/usr/bin/docker").arg("image").arg("inspect").arg("yampdf-toolbox")
        .output().map(|o| o.status.success()).unwrap_or(false);
    if !docker { return; }
    let job = json!({
        "contractVersion":0,"operation":"render","html":"<h1>x</h1>",
        "styles":[{"type":"scss","content":"h1 { color: $undefined "}],"size":"A5"
    });
    let e = execute(&job, &opts()).unwrap_err();
    assert_eq!(e.code, "COMPILE_FAILED");
}