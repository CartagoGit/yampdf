//! Planner tests — execute() semantics verified on real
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
    let e = execute(&json!({
        "contractVersion":0,
        "operation":"renderBatch",
        "repeatOrder":"sideways",
        "documents":[{"html":"<p>x</p>","size":"A5"}]
    }), &opts()).unwrap_err();
    assert_eq!(e.code, "INVALID_INPUT");
    assert!(e.message.contains("repeatOrder"));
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
fn explicit_wide_size_overrides_css_page_orientation() {
    if !engine() { return; }
    let job = json!({
        "contractVersion":0,
        "operation":"render",
        "html":"<style>@page{size:A5 portrait;margin:5mm}main{width:100%;height:100%}</style><main>wide</main>",
        "size":["50mm","30mm"]
    });
    let pdf = execute(&job, &opts()).unwrap();
    let info = inspect(&pdf, "inspect").unwrap();
    assert!((info.boxes_mm[0].0 - 50.0).abs() < 0.5, "unexpected width: {:?}", info.boxes_mm[0]);
    assert!((info.boxes_mm[0].1 - 30.0).abs() < 0.5, "unexpected height: {:?}", info.boxes_mm[0]);
}

#[test]
fn explicit_size_rejects_conflicting_important_page_size() {
    if !engine() { return; }
    let job = json!({
        "contractVersion": 0,
        "operation": "render",
        "enginePolicy": "offline",
        "html": "<style>@page{size:A5 portrait !important;margin:0}</style><main>Label</main>",
        "size": ["50mm", "30mm"],
    });
    let error = execute(&job, &opts()).unwrap_err();
    assert_eq!(error.code, "INVALID_INPUT");
    assert!(error.message.contains("page 1"), "{}", error.message);
}

#[test]
fn explicit_size_rejects_later_conflicting_page_but_css_mode_preserves_it() {
    if !engine() { return; }
    let html = concat!(
        "<style>@page{size:50mm 30mm;margin:0}",
        "@page alternate{size:70mm 90mm !important}",
        ".alternate{page:alternate}</style>",
        "<main>First label</main><main class=alternate>Second label</main>",
    );
    let mut job = json!({
        "contractVersion": 0,
        "operation": "render",
        "enginePolicy": "offline",
        "html": html,
        "size": ["50mm", "30mm"],
    });
    let error = execute(&job, &opts()).unwrap_err();
    assert_eq!(error.code, "INVALID_INPUT");
    assert!(error.message.contains("page 2"), "{}", error.message);
    assert!(error.message.contains("size: 'css'"), "{}", error.message);

    job["size"] = json!("css");
    let pdf = execute(&job, &opts()).unwrap();
    let info = inspect(&pdf, "inspect").unwrap();
    assert_eq!(info.pages, 2);
    for ((width, height), (expected_width, expected_height)) in info.boxes_mm.into_iter().zip([(50.0, 30.0), (70.0, 90.0)]) {
        assert!((width - expected_width).abs() <= 0.5 && (height - expected_height).abs() <= 0.5,
            "unexpected CSS page size: {width:.3} × {height:.3} mm");
    }
}

#[test]
fn batch_interleaves_corresponding_pages_without_losing_geometry() {
    if !engine() { return; }
    let job = json!({
        "contractVersion": 0, "operation": "renderBatch", "repeatOrder": "interleaved",
        "documents": [
            {"contractVersion":0,"operation":"render","html":"<style>@page{size:100mm 50mm;margin:0}.page{break-after:page}.page:last-child{break-after:auto}</style><section class=page>A1</section><section class=page>A2</section>","size":["100mm","50mm"]},
            {"contractVersion":0,"operation":"render","html":"<style>@page{size:150mm 50mm;margin:0}.page{break-after:page}.page:last-child{break-after:auto}</style><section class=page>B1</section><section class=page>B2</section>","size":["150mm","50mm"]}
        ]
    });
    let pdf = execute(&job, &opts()).unwrap();
    let info = inspect(&pdf, "inspect").unwrap();
    assert_eq!(info.pages, 4);
    let widths: Vec<f64> = info.boxes_mm.iter().map(|page_box| page_box.0).collect();
    assert!((widths[0] - 100.0).abs() < 0.5, "unexpected page order: {widths:?}");
    assert!((widths[1] - 150.0).abs() < 0.5, "unexpected page order: {widths:?}");
    assert!((widths[2] - 100.0).abs() < 0.5, "unexpected page order: {widths:?}");
    assert!((widths[3] - 150.0).abs() < 0.5, "unexpected page order: {widths:?}");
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