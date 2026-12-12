//! The document's relative resources resolve against ITS OWN directory.
//!
//! The HTML is staged into a temporary directory and navigated there, so
//! Chromium resolved every relative reference against the TEMPORARY
//! directory: `<img src="./images/logo.png">` looked for the image next to
//! a file that does not exist, and the image silently disappeared.
//!
//! The staged document now carries a `<base href>` pointing at the
//! directory the document came from, injected before any relative
//! reference, so the resolution is the document's own.
//!
//! cargo test --release --test render_resources_spec -- --test-threads=1
use std::fs;
use std::path::{Path, PathBuf};

use base64::Engine as _;
use yampdf::contract::job_contract::validate_job;
use yampdf::planner_service::{execute, PlannerOptions};
use yampdf::render_service::stage_html;

/// A 1x1 PNG (the smallest image a browser will really load).
const PNG_1PX: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

fn temp_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "yampdf-resources-{tag}-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

/// A document with a sibling image, in the document's own directory.
fn document_with_sibling_image(dir: &Path) -> PathBuf {
    fs::create_dir_all(dir.join("images")).unwrap();
    fs::write(
        dir.join("images/logo.png"),
        base64::engine::general_purpose::STANDARD.decode(PNG_1PX).unwrap(),
    )
    .unwrap();
    let html = dir.join("doc.html");
    fs::write(
        &html,
        "<!DOCTYPE html><html><head><style>@page{size:60mm 40mm;margin:0}</style></head>\
         <body style=\"margin:0\"><img src=\"./images/logo.png\" width=\"20\" height=\"20\"></body></html>",
    )
    .unwrap();
    html
}

/// The staged document's text.
fn staged_html(job_json: serde_json::Value) -> String {
    let job = validate_job(&job_json).expect("the job is valid");
    let yampdf::contract::job_contract::Job::Render(job) = job else {
        panic!("expected a render job")
    };
    let staging = std::env::temp_dir().join(format!(
        "yampdf-staging-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&staging).unwrap();
    let path = stage_html(&job, &staging).expect("the document must be staged");
    let text = fs::read_to_string(&path).expect("the staged document must be readable");
    let _ = fs::remove_dir_all(&staging);
    text
}

/// The base URL the staged document declares, if any.
fn base_href(html: &str) -> Option<String> {
    let start = html.find("<base href=\"")? + "<base href=\"".len();
    let rest = &html[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

#[test]
fn the_staged_document_declares_the_documents_own_directory() {
    let dir = temp_dir("base");
    let html = document_with_sibling_image(&dir);
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": html.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    }));
    let base = base_href(&staged).expect("the staged document must declare a base URL");
    assert!(
        base.starts_with("file://"),
        "the base URL must be a file URL: {base}"
    );
    assert!(
        base.contains("yampdf-resources-base-"),
        "the base URL must point at the document's own directory: {base}"
    );
    // The tag comes FIRST, so it governs the references that follow.
    let head = staged.find("<head>").expect("the document must have a head");
    let base_at = staged.find("<base ").expect("the base tag must be present");
    assert!(
        base_at > head && base_at - head < 40,
        "the base tag must come right after the head, so it governs every reference: {staged}"
    );
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn the_base_url_is_percent_encoded() {
    // A directory with a space in its name must not produce a malformed
    // URL: the browser would resolve it against the wrong base.
    let dir = temp_dir("with space");
    let html = document_with_sibling_image(&dir);
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": html.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    }));
    let base = base_href(&staged).expect("the staged document must declare a base URL");
    assert!(
        !base.contains(' '),
        "the base URL must be percent-encoded: {base}"
    );
    assert!(
        base.contains("%20"),
        "the space must be encoded as %20: {base}"
    );
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn an_inline_document_uses_the_declared_base_directory() {
    let dir = temp_dir("inline");
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<html><head></head><body><img src=\"./logo.png\"></body></html>",
        "baseDir": dir.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    }));
    let base = base_href(&staged).expect("an inline document with a baseDir must declare a base URL");
    assert!(base.starts_with("file://"), "the base URL must be a file URL: {base}");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_document_without_an_origin_gets_no_base_url() {
    // Nothing is invented: without a known origin there is no base to
    // declare, and the current behaviour is kept.
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<html><head></head><body><p>no origin</p></body></html>",
        "size": ["60mm", "40mm"],
    }));
    assert!(
        base_href(&staged).is_none(),
        "a document without an origin must not get a base URL: {staged}"
    );
}

#[test]
fn the_rendered_pdf_contains_the_documents_own_image() {
    // The end-to-end proof: the image the document references is IN the
    // PDF. Before the fix the relative reference resolved against the
    // temporary directory and the image was simply missing.
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned");
        return;
    }
    let dir = temp_dir("render");
    let html = document_with_sibling_image(&dir);
    let job = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": html.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    });
    let pdf = execute(&job, &PlannerOptions::default()).expect("the render must succeed");
    let doc = lopdf::Document::load_mem(&pdf).expect("the rendered PDF must load");
    let mut sizes = Vec::new();
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype == b"Image" {
            let w = stream.dict.get(b"Width").ok().and_then(|v| v.as_i64().ok()).unwrap_or(-1);
            let h = stream.dict.get(b"Height").ok().and_then(|v| v.as_i64().ok()).unwrap_or(-1);
            sizes.push((w, h));
        }
    }
    // The image must be THE DOCUMENT'S OWN: the source is a 1x1 PNG. A
    // missing image is not a missing object — Chromium draws its
    // broken-image PLACEHOLDER, which is 14x16. So the dimensions are what
    // tell the real image from the placeholder.
    assert!(
        sizes.iter().any(|(w, h)| *w == 1 && *h == 1),
        "the document's own 1x1 image must be in the rendered PDF, found {sizes:?}"
    );
    assert!(
        !sizes.iter().any(|(w, h)| *w == 14 && *h == 16),
        "the broken-image placeholder must not be in the PDF: {sizes:?}"
    );
    let _ = fs::remove_dir_all(&dir);
}
