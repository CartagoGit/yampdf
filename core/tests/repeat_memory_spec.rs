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
