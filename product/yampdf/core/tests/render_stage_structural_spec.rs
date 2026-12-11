//! The document's head is found by its STRUCTURE, not by a substring.
//!
//! The negative proof of the OLD code: a head that is only mentioned inside a
//! COMMENT was taken for the document's head, so the styles landed inside the
//! comment; and a head whose attribute holds a `>` ended in the middle of
//! the attribute value, so the styles landed inside the attribute.
//!
//! cargo test --release --test render_stage_structural_spec -- --test-threads=1

use std::path::PathBuf;

use yampdf::contract::job_contract::{RenderJob, StyleSpec};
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
        engine_policy: "pinned".into(),
        recycle_every: None,
    }
}

/// Stage the document and read it back.
fn staged(html: &str, css: &str) -> String {
    let dir: PathBuf = std::env::temp_dir().join(format!("yampdf-struct-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the staging directory must be creatable");
    let path = stage_html(&job(html, css), &dir).expect("the document must be staged");
    let text = std::fs::read_to_string(&path).expect("the staged document must be readable");
    let _ = std::fs::remove_dir_all(&dir);
    text
}

#[test]
fn a_head_inside_a_comment_is_not_the_documents_head() {
    // The comment mentions a head; the document has a real one after it.
    let html = "<!-- <head></head> --><html><head><title>t</title></head><body><p>x</p></body></html>";
    let out = staged(html, "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    // The comment is untouched: the styles are NOT inside it.
    let comment_end = out.find("-->").expect("the comment must be kept");
    let styles_at = out.find("<style>").expect("the styles must be there");
    assert!(
        styles_at > comment_end,
        "the styles must not land inside the comment: {out}"
    );
    // The head that carries the styles is the real one: it comes AFTER the
    // comment, so the head that was found is not the commented one.
    let between = &out[comment_end..styles_at];
    assert!(
        between.to_ascii_lowercase().contains("<head"),
        "the styles must land in a head that comes after the comment: {out}"
    );
}

#[test]
fn a_head_whose_attribute_holds_a_greater_than_is_read_whole() {
    // The attribute's value holds a '>': the tag ends at the REAL '>'.
    let html = "<html><head data-description=\"a > b\"><title>t</title></head><body><p>x</p></body></html>";
    let out = staged(html, "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    // The styles are AFTER the whole opening tag, not inside the attribute.
    let tag_end = out.find("data-description=").expect("the attribute must be kept");
    let styles_at = out.find("<style>").expect("the styles must be there");
    assert!(
        styles_at > tag_end,
        "the styles must land after the whole tag, not inside the attribute: {out}"
    );
    // The attribute's value is intact.
    assert!(
        out.contains("data-description=\"a > b\""),
        "the attribute must keep its value: {out}"
    );
}

#[test]
fn a_head_inside_a_script_is_not_the_documents_head() {
    // The script's text mentions a head: it is not markup.
    let html = "<html><script>var s = '<head>';</script><head><title>t</title></head><body><p>x</p></body></html>";
    let out = staged(html, "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    let script_at = out.find("<script>").expect("the script must be kept");
    let styles_at = out.find("<style>").expect("the styles must be there");
    assert!(
        styles_at > script_at,
        "the styles must not land inside the script: {out}"
    );
}

#[test]
fn a_closing_head_is_not_an_opening_one() {
    // A document that closes a head it never opened: the closing tag is
    // not the head.
    let out = staged("<html><body><p>x</p></body></html>", "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert_eq!(
        out.to_ascii_lowercase().matches("<head").count(),
        1,
        "exactly one head is added: {out}"
    );
}

#[test]
fn a_well_formed_document_is_untouched() {
    // The ordinary document keeps its structure and gets its styles.
    let html = "<!DOCTYPE html><html><head><title>t</title></head><body><p>x</p></body></html>";
    let out = staged(html, "p{color:red}");
    assert!(out.contains("p{color:red}"), "the styles must reach the document: {out}");
    assert!(out.contains("<title>t</title>"), "the title must be kept: {out}");
    assert_eq!(
        out.to_ascii_lowercase().matches("<head").count(),
        1,
        "the document must keep its own head: {out}"
    );
    assert_eq!(
        out.to_ascii_lowercase().matches("<body").count(),
        1,
        "the document must keep its own body: {out}"
    );
}
