//! The repeat asks for the rendered bytes ONCE.
//!
//! The planner used to clone the rendered document once per page and merge
//! the copies: a repeat of 200 pages asked for the whole document 200 times
//! and wrote 200 bodies. The core's repeat imports the body once, so the
//! planner hands the bytes over by reference.
//!
//! cargo test --release --test repeat_memory_spec -- --test-threads=1
use serde_json::json;
use yampdf::pdf_service::{inspect, merge};
use yampdf::planner_service::{execute, PlannerOptions};

fn engine() -> bool {
    yampdf::engine_service::resolve_engine().is_some()
}

const PAGES: usize = 200;

/// A document of THREE pages, each one saying its own name.
const THREE_PAGES: &str = "<style>@page{size:100mm 50mm;margin:0}.a{page-break-after:always}.b{page-break-after:always}</style><div class='a'>first</div><div class='b'>second</div><div>third</div>";

/// What every page of a PDF DRAWS, in the order the pages come: the
/// decompressed content stream of each page.
fn what_every_page_draws(pdf: &[u8]) -> Vec<Vec<u8>> {
    let doc = lopdf::Document::load_mem(pdf).expect("the PDF must load");
    doc.get_pages()
        .values()
        .map(|id| {
            let page = doc.get_object(*id).unwrap().as_dict().unwrap();
            let content_id = page.get(b"Contents").unwrap().as_reference().unwrap();
            let content = doc.get_object(content_id).unwrap().as_stream().unwrap();
            content.decompressed_content().expect("the content stream must decode")
        })
        .collect()
}

#[test]
fn the_repeat_does_not_write_a_body_per_page() {
    if !engine() {
        return;
    }
    let html = "<style>@page{size:100mm 50mm;margin:0}</style><h1>body</h1>";
    let one = execute(
        &json!({"contractVersion":0,"operation":"render","html":html,"size":["100mm","50mm"]}),
        &PlannerOptions::default(),
    )
    .expect("the render must succeed");
    let repeated = execute(
        &json!({
            "contractVersion":0,"operation":"repeat","html":html,"size":["100mm","50mm"],
            "repeat":{"count":PAGES}
        }),
        &PlannerOptions::default(),
    )
    .expect("the repeat must succeed");

    assert_eq!(
        inspect(&repeated, "inspect").unwrap().pages,
        PAGES,
        "the repeated document must have {PAGES} pages"
    );
    // What the old path wrote: the merge of the same document, once per page.
    let merged = merge(&vec![one.clone(); PAGES], "merge").expect("merge must succeed");
    assert!(
        repeated.len() * 4 < merged.len(),
        "the repeat must not write a body per page: {} bytes for {} pages, against {} bytes for the merge of the same document",
        repeated.len(),
        PAGES,
        merged.len()
    );
}

#[test]
fn the_planner_keeps_the_document_order() {
    if !engine() {
        eprintln!("SKIPPED: no engine on this machine, the planner's repeat is not exercised");
        return;
    }
    // The planner's repeat renders ONCE and repeats the DOCUMENT. The
    // repeated document must read the source's page sequence once per
    // repetition: A B C A B C, and not A A A B B B.
    let one = execute(
        &json!({"contractVersion":0,"operation":"render","html":THREE_PAGES,"size":["100mm","50mm"]}),
        &PlannerOptions::default(),
    )
    .expect("the render must succeed");
    let source_drawn = what_every_page_draws(&one);
    assert_eq!(source_drawn.len(), 3, "the rendered document must have three pages");
    let repeated = execute(
        &json!({
            "contractVersion":0,"operation":"repeat","html":THREE_PAGES,"size":["100mm","50mm"],
            "repeat":{"count":2}
        }),
        &PlannerOptions::default(),
    )
    .expect("the repeat must succeed");
    let drawn = what_every_page_draws(&repeated);
    assert_eq!(drawn.len(), 6, "the repeated document must have six pages");
    let mut expected: Vec<Vec<u8>> = Vec::new();
    for _ in 0..2 {
        expected.extend(source_drawn.iter().cloned());
    }
    assert_eq!(
        drawn, expected,
        "the repeated document must read the source's page sequence once per repetition"
    );
}

#[test]
fn the_planner_refuses_a_repeat_that_asks_for_too_many_pages() {
    if !engine() {
        eprintln!("SKIPPED: no engine on this machine, the planner's repeat is not exercised");
        return;
    }
    // Three pages repeated 40 000 times is 120 000 pages: more than the
    // bound allows, even though the count alone is under it. The message
    // names the TOTAL, not only the count.
    let err = execute(
        &json!({
            "contractVersion":0,"operation":"repeat","html":THREE_PAGES,"size":["100mm","50mm"],
            "repeat":{"count":40_000}
        }),
        &PlannerOptions::default(),
    )
    .expect_err("the repeat must be refused");
    assert_eq!(err.code, "INVALID_INPUT", "the refusal must be INVALID_INPUT");
    assert!(
        err.message.contains("120000"),
        "the message must name the total number of pages: {}",
        err.message
    );
}

#[test]
fn the_planner_refuses_an_absurd_count_before_it_renders() {
    // The count is checked BEFORE the render, so this refusal does not
    // need an engine: the job never reaches one.
    let err = execute(
        &json!({
            "contractVersion":0,"operation":"repeat","html":"<p>x</p>",
            "repeat":{"count":1_000_000_000u64}
        }),
        &PlannerOptions::default(),
    )
    .expect_err("the repeat must be refused");
    assert_eq!(err.code, "INVALID_INPUT", "the refusal must be INVALID_INPUT");
    assert!(
        err.message.contains("1000000000"),
        "the message must name the count: {}",
        err.message
    );
}
