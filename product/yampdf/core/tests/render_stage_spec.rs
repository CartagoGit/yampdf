//! The staged document is found by its STRUCTURE, not by a substring.
//!
//! The staging looked for the literal `<head>`: a head in capitals, a head
//! with attributes and a head with a space before the bracket were not found,
//! so the whole document was WRAPPED in another one — the caller's own body
//! ended up nested inside a body of ours, and the head the caller wrote was
//! lost.
//!
//! cargo test --release --test render_stage_spec -- --test-threads=1

use std::path::PathBuf;

use yampdf::contract::job_contract::{RenderJob, StyleSpec};
use yampdf::io::process_guard::TempDir;
use yampdf::render_service::stage_html;

/// A render job with one inline stylesheet.
fn job(html: &str, css: &str) -> RenderJob {
    RenderJob {
        html: Some(html.to_string()),
        html_file: None,
        base_dir: None,
        styles: vec![StyleSpec { kind: "css".into(), content: Some(css.into()), file: None }],
        size: None,
        margin: None,
        js: false,
        network: false,
        wait_for_network: false,
        image_optimization: Default::default(),
        engine_policy: yampdf::contract::job_contract::EnginePolicy::Pinned,
        recycle_every: None,
    }
}

/// The head TAGS of the document. A `<header` is not a head: the name must
/// END at the tag, the way a browser reads it.
fn head_tags(html: &str) -> usize {
    let lower = html.to_ascii_lowercase();
    let mut count = 0;
    let mut from = 0usize;
    while let Some(found) = lower[from..].find("<head") {
        let after = from + found + "<head".len();
        if lower[after..]
            .chars()
            .next()
            .map(|c| c == '>' || c == '/' || c.is_whitespace())
            .unwrap_or(false)
        {
            count += 1;
        }
        from = after;
    }
    count
}

/// Stage the document and read it back.
fn staged(html: &str, css: &str) -> String {
    let dir = TempDir::create(&std::env::temp_dir(), "yampdf-stage-spec-").unwrap();
    let path = stage_html(&job(html, css), &dir.path().to_path_buf()).expect("the document must be staged");
    std::fs::read_to_string(path).expect("the staged document must be readable")
}

#[test]
fn implicit_head_markup_precedes_fragment_text_without_relocating_the_doctype() {
    for late_style in ["<style>p{margin:0}</style>", "<link rel=stylesheet href=page.css>"] {
        let prologue = "<!-- cover --><!DoCtYpE html>";
        let content = format!("Lead text{late_style}<p>More</p>");
        let out = staged(&format!("{prologue}{content}"), "p{color:red}");
        assert!(out.starts_with(prologue), "{out}");
        assert_eq!(out.to_ascii_lowercase().matches("<!doctype").count(), 1);
        assert_eq!(head_tags(&out), 1);
        assert!(out.find("</head>").unwrap() < out.find("Lead text").unwrap(), "{out}");
        assert!(out.contains(&content), "{out}");
    }
}

#[test]
fn the_styles_reach_a_head_in_capitals() {
    let out = staged("<!DOCTYPE html><HTML><HEAD><title>t</title></HEAD><BODY><p>x</p></BODY></HTML>", "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert_eq!(
        head_tags(&out),
        1,
        "the document must keep its OWN head, and get no other one: {out}"
    );
    assert!(
        out.to_ascii_lowercase().contains("<title>t</title>"),
        "the document's own head must be kept: {out}"
    );
}

#[test]
fn the_styles_reach_a_head_with_attributes() {
    let out = staged("<html><head lang=\"en\" data-x=\"1\"><title>t</title></head><body><p>x</p></body></html>", "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert!(out.contains("lang=\"en\""), "the head must keep its attributes: {out}");
    assert_eq!(
        head_tags(&out),
        1,
        "the document must keep its OWN head, and get no other one: {out}"
    );
}

#[test]
fn the_styles_reach_a_head_with_a_space_before_the_bracket() {
    let out = staged("<html><head ><title>t</title></head><body><p>x</p></body></html>", "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert_eq!(
        head_tags(&out),
        1,
        "the document must keep its OWN head, and get no other one: {out}"
    );
}

#[test]
fn the_styles_reach_a_document_with_no_head_at_all() {
    // A body and no head: the head is put BEFORE the body, so the
    // document's own body is kept.
    let out = staged("<body><p>x</p></body>", "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert_eq!(
        out.to_ascii_lowercase().matches("<body").count(),
        1,
        "the document must keep its own body, and only one: {out}"
    );
}

#[test]
fn a_document_that_declares_its_html_is_never_wrapped() {
    let out = staged("<!DOCTYPE html><html><head><title>t</title></head><body><p>x</p></body></html>", "p{color:red}");
    assert_eq!(
        out.to_ascii_lowercase().matches("<html").count(),
        1,
        "the document must not be wrapped in another html: {out}"
    );
    assert_eq!(
        out.to_ascii_lowercase().matches("<body").count(),
        1,
        "the document must not be wrapped in another body: {out}"
    );
    assert_eq!(
        head_tags(&out),
        1,
        "the document must not be given another head: {out}"
    );
}

#[test]
fn a_document_with_no_structure_at_all_is_wrapped() {
    // Nothing to preserve: the document is given a structure, once.
    let out = staged("<p>x</p>", "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert_eq!(
        out.to_ascii_lowercase().matches("<html").count(),
        1,
        "the document must be wrapped ONCE: {out}"
    );
}

#[test]
fn the_base_reaches_the_document_whatever_its_head_looks_like() {
    // The base governs the relative references: it must land in the head
    // of the document, whatever the head looks like.
    for html in [
        "<!DOCTYPE html><HTML><HEAD></HEAD><BODY></BODY></HTML>",
        "<html><head lang=\"en\"></head><body></body></html>",
        "<html><head ></head><body></body></html>",
        "<body><p>x</p></body>",
    ] {
        let dir = std::env::temp_dir().join(format!("yampdf-base-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("the staging directory must be creatable");
        let mut j = job(html, "");
        j.base_dir = Some(dir.to_str().unwrap().to_string());
        let path = stage_html(&j, &dir).expect("the document must be staged");
        let out = std::fs::read_to_string(&path).expect("the staged document must be readable");
        let _ = std::fs::remove_dir_all(&dir);
        assert!(
            out.contains("<base href="),
            "the base must reach the document ({html}): {out}"
        );
        // The base governs the relative references: it must be INSIDE the
        // head, after the head's own opening tag.
        let lower = out.to_ascii_lowercase();
        let head_at = lower.find("<head").unwrap_or(usize::MAX);
        let head_end = lower.find("</head").unwrap_or(out.len());
        let base_at = out.find("<base href=").expect("the base must be in the document");
        assert!(
            head_at != usize::MAX && base_at > head_at && base_at < head_end,
            "the base must be in the head ({html}): {out}"
        );
    }
}

#[test]
fn a_header_is_not_a_head() {
    // `<header` is not a head: the document's own header must not be
    // mistaken for one.
    let out = staged("<html><header>top</header><body><p>x</p></body></html>", "p{color:red}");
    assert_eq!(
        head_tags(&out),
        1,
        "exactly one head is added, and the header is not one: {out}"
    );
    assert!(out.contains("<header>top</header>"), "the header must be kept: {out}");
}

#[test]
fn the_staging_directory_is_the_one_it_is_given() {
    // The staging writes into the directory it is given: the document is
    // staged there and nowhere else.
    let dir = std::env::temp_dir().join(format!("yampdf-stage-dir-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the staging directory must be creatable");
    let path: PathBuf = stage_html(&job("<p>x</p>", ""), &dir).expect("the document must be staged");
    assert!(path.starts_with(&dir), "the document must be staged in the given directory: {path:?}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[cfg(unix)]
fn the_staged_file_is_private_inside_a_caller_directory() {
    use std::fs::{self, Permissions};
    use std::os::unix::fs::PermissionsExt;

    let caller = TempDir::create(&std::env::temp_dir(), "yampdf-stage-caller-spec-").unwrap();
    let dir = caller.path().to_path_buf();
    fs::set_permissions(&dir, Permissions::from_mode(0o755)).unwrap();
    let asset = dir.join("caller.txt");
    fs::write(&asset, "caller content").unwrap();
    fs::set_permissions(&asset, Permissions::from_mode(0o644)).unwrap();

    let document = "<!doctype html><html><head></head><body>Exact document</body></html>";
    let mut render_job = job(document, "");
    render_job.styles.clear();
    let output = stage_html(&render_job, &dir).unwrap();
    assert_eq!(fs::read_to_string(&output).unwrap(), document);
    assert_eq!(output.parent(), Some(dir.as_path()));
    assert_eq!(fs::metadata(&output).unwrap().permissions().mode() & 0o777, 0o600);
    assert_eq!(fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o755);
    assert_eq!(fs::metadata(&asset).unwrap().permissions().mode() & 0o777, 0o644);
    assert_eq!(fs::read_to_string(asset).unwrap(), "caller content");
}
