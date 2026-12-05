//! The contract REFUSES a malformed job; it never panics.
//!
//! The renderer stamps the operation into every document of a batch, and
//! stamping a NUMBER is a panic, not an error: a caller that sends a
//! number instead of a job took the worker down instead of being
//! answered. A malformed job is an INVALID_INPUT, and that is what a
//! caller may rely on.
//!
//! cargo test --release --test job_contract_spec -- --test-threads=1
use serde_json::json;
use yampdf::contract::job_contract::validate_job;
use yampdf::planner_service::{execute, PlannerOptions};

/// A batch whose documents array holds `entry` where a job belongs.
fn batch_with(entry: serde_json::Value) -> serde_json::Value {
    json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "documents": [entry]
    })
}

/// The refusal a malformed job gets: a code and a message, never a panic.
fn refusal(job: &serde_json::Value) -> (String, String) {
    match validate_job(job) {
        Ok(_) => panic!("the job must be refused, not accepted"),
        Err(e) => (e.code.to_string(), e.message.clone()),
    }
}

#[test]
fn a_document_that_is_not_a_job_is_refused() {
    let (code, message) = refusal(&batch_with(json!(123)));
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(
        message.contains("documents[0]"),
        "the refusal must name the entry it refused: {message}"
    );
}

#[test]
fn every_malformed_document_is_refused_the_same_way() {
    // A string, a boolean, an array and a null are refused exactly like
    // the number: the same code, and the refusal names the entry.
    for entry in [
        json!("not a job"),
        json!(true),
        json!([1, 2]),
        json!(null),
    ] {
        let (code, message) = refusal(&batch_with(entry.clone()));
        assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
        assert!(
            message.contains("documents[0]"),
            "the refusal must name the entry it refused: {message}"
        );
    }
}

#[test]
fn the_planner_answers_a_malformed_batch_instead_of_dying() {
    // The same job through the planner: the caller gets the refusal, and
    // the process is still alive to answer the next one.
    let err = execute(&batch_with(json!(123)), &PlannerOptions::default())
        .expect_err("the malformed batch must be refused");
    assert_eq!(err.code, "INVALID_INPUT", "the refusal must carry the stable code");
    // The process survived: a second, well-formed refusal still comes back.
    let err = execute(&batch_with(json!("x")), &PlannerOptions::default())
        .expect_err("the malformed batch must be refused");
    assert_eq!(err.code, "INVALID_INPUT");
}

#[test]
fn a_well_formed_batch_is_still_accepted() {
    // The refusal must not swallow the valid jobs: the contract accepts
    // what it always accepted.
    let job = json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "documents": [
            {"html": "<p>a</p>", "size": ["100mm", "50mm"]}
        ]
    });
    assert!(
        validate_job(&job).is_ok(),
        "a well-formed batch must still be accepted"
    );
}
