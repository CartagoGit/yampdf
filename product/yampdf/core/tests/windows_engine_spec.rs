//! Exercise the real sandboxed, managed browser on the Windows x64 runner.
#![cfg(all(windows, target_arch = "x86_64"))]

use std::fs;

use yampdf::io::process_guard::TempDir;
use yampdf::render::render_service::{RenderOptions, RenderSession};

#[test]
#[ignore = "requires the provisioned, checksum-verified Windows browser"]
fn managed_renderer_prints_the_actual_document_offline() {
    assert!(!yampdf::engine_service::no_sandbox());
    let engine = yampdf::engine_service::ensure_engine("offline").expect("verified managed engine");
    assert_eq!(engine.file_name().unwrap(), "chrome-headless-shell.exe");
    let scratch = TempDir::create(&std::env::temp_dir(), "yampdf owned # ").unwrap();
    let html = scratch.path().join("document & é.html");
    fs::write(
        &html,
        "<!doctype html><meta charset=utf-8><style>@page{size:120mm 60mm;margin:0}</style><main>YAMPDF NATIVE WINDOWS</main>",
    )
    .unwrap();
    let mut session = RenderSession::start(None, 30_000).expect("sandboxed DevTools session");
    let pdf = session
        .render(
            &html,
            &RenderOptions {
                prefer_css_page_size: true,
                size_mm: None,
                margin_mm: None,
                js: false,
                network: false,
                wait_for_network: false,
            },
        )
        .expect("real managed renderer PDF");
    let document = lopdf::Document::load_mem(&pdf).expect("parse the rendered PDF");
    assert_eq!(document.get_pages().len(), 1);
    let text = document.extract_text(&[1]).expect("read the printed DOM");
    assert!(text.contains("YAMPDF NATIVE WINDOWS"), "unexpected PDF text: {text}");
    let info = yampdf::pdf::pdf_service::inspect(&pdf, "windows proof").unwrap();
    let (width, height) = info.boxes_mm[0];
    assert!((width - 120.).abs() < 0.5 && (height - 60.).abs() < 0.5);
    eprintln!("Windows managed renderer: one page {:.3} × {:.3} mm", width, height);
    drop(session);
}
