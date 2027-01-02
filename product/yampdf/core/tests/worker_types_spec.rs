//! A path, a margin and a gap of the wrong type are refused, not emptied.
//!
//! The negative proof of the OLD code: the paths were read with
//! `as_str().unwrap_or("")`, so a job that asked to merge a NUMBER turned
//! the number into an empty path and was answered RESOURCE_MISSING — the
//! caller was told to look for a file that was never named.
//!
//! cargo test --release --test worker_types_spec -- --test-threads=1

use serde_json::json;

/// The answer the worker gives for a job.
fn answer(job: &serde_json::Value) -> (String, String) {
    let line = serde_json::to_string(job).expect("the job must be serializable");
    let frame = yampdf::transport::worker_service::handle(&line, None);
    // The frame is the answer: 4 bytes of header length, then the header
    // JSON, then the payload. The header says whether it is ok.
    let header_len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: serde_json::Value =
        serde_json::from_slice(&frame[4..4 + header_len]).expect("the header must be JSON");
    let ok = header.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    if ok {
        return ("OK".to_string(), String::new());
    }
    let code = header.get("code").and_then(|v| v.as_str()).unwrap_or("?").to_string();
    let message = header.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string();
    (code, message)
}

/// A merge whose input is not a string.
fn merge_with(input: serde_json::Value) -> serde_json::Value {
    json!({
        "contractVersion": 0,
        "operation": "merge",
        "inputs": [input]
    })
}

#[test]
fn inline_pdf_shape_and_base64_are_refused_with_the_index_and_no_source_text() {
    let cases = [
        (json!([]), "inputsBase64"),
        (json!([42]), "inputsBase64[0]"),
        (json!(["dGVzdA==", "source text 123!"]), "inputsBase64[1]"),
        (json!(["ZE=="]), "inputsBase64[0]"), // Non-zero unused base64 bits.
        (json!(["Zg"]), "inputsBase64[0]"), // Missing required padding.
        (json!(vec!["Zg=="; 65]), "inputsBase64[64]"),
    ];
    for (inputs, field) in cases {
        let job = json!({"contractVersion": 0, "operation": "merge", "inputsBase64": inputs});
        let (code, message) = answer(&job);
        assert_eq!(code, "INVALID_INPUT", "{message}");
        assert!(message.contains(field), "{message}");
        assert!(!message.contains("source text 123!"), "{message}");
    }

    for (operation, inline_field) in [("merge", "inputsBase64"), ("inspect", "bytesBase64")] {
        let mut job = json!({"contractVersion": 0, "operation": operation, "inputs": ["unused.pdf"]});
        job[inline_field] = if operation == "merge" { json!(["Zg=="]) } else { json!("Zg==") };
        let (code, message) = answer(&job);
        assert_eq!(code, "INVALID_INPUT", "{message}");
        assert!(message.contains(inline_field), "{message}");
        assert!(!message.contains("unused.pdf"), "{message}");
    }
}

#[test]
fn a_path_of_the_wrong_type_is_refused_and_named() {
    for (operation, job) in [
        ("merge", merge_with(json!(42))),
        ("merge", merge_with(json!(true))),
        ("merge", merge_with(json!(null))),
        ("merge", merge_with(json!(["a.pdf"]))),
    ] {
        let (code, message) = answer(&job);
        assert_eq!(
            code, "INVALID_INPUT",
            "a number where a path belongs is a job the caller wrote wrong ({operation}): {message}"
        );
        assert!(
            message.contains("inputs[0]"),
            "the refusal must name the field it refused: {message}"
        );
    }
}

#[test]
fn a_path_of_the_right_type_that_names_nothing_is_still_resource_missing() {
    // The two refusals are told apart: a string that names a file that is
    // not there is RESOURCE_MISSING (the caller can act on it), and only a
    // field of the WRONG type is INVALID_INPUT.
    let (code, message) = answer(&merge_with(json!("/tmp/yampdf-does-not-exist.pdf")));
    assert_eq!(
        code, "RESOURCE_MISSING",
        "a path that names nothing is a file the caller must provide: {message}"
    );
    assert!(
        message.contains("yampdf-does-not-exist.pdf"),
        "the refusal must name the path it looked for: {message}"
    );
}

#[test]
fn an_inspect_of_a_wrong_type_is_refused_and_named() {
    let job = json!({
        "contractVersion": 0,
        "operation": "inspect",
        "inputs": [42]
    });
    let (code, message) = answer(&job);
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(
        message.contains("inputs[0]"),
        "the refusal must name the field it refused: {message}"
    );
}

#[test]
fn a_split_with_a_range_of_the_wrong_type_is_refused_and_named() {
    let job = json!({
        "contractVersion": 0,
        "operation": "split",
        "inputs": ["/tmp/whatever.pdf"],
        "ranges": [7]
    });
    let (code, message) = answer(&job);
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(
        message.contains("ranges"),
        "the refusal must name the field it refused: {message}"
    );
}

#[test]
fn a_compose_with_a_margin_of_the_wrong_type_is_refused_and_named() {
    let job = json!({
        "contractVersion": 0,
        "operation": "compose",
        "inputs": ["/tmp/a.pdf"],
        "sheet": ["100mm", "50mm"],
        "margin": 10
    });
    let (code, message) = answer(&job);
    assert_eq!(code, "INVALID_INPUT", "the refusal must carry the stable code");
    assert!(
        message.contains("margin"),
        "the refusal must name the field it refused: {message}"
    );
}

#[test]
fn the_well_formed_jobs_keep_their_meaning() {
    // The refusal must not swallow the valid jobs: a path of the right type
    // is still a path, and the operation that names a file that is not there
    // is still RESOURCE_MISSING.
    let job = merge_with(json!("/tmp/yampdf-also-does-not-exist.pdf"));
    let (code, message) = answer(&job);
    assert_eq!(code, "RESOURCE_MISSING", "the valid job keeps its meaning: {message}");
    assert!(
        message.contains("yampdf-also-does-not-exist.pdf"),
        "the refusal must name the path it looked for: {message}"
    );
}

#[test]
fn buffered_pdf_paths_reject_directories_and_report_the_input_index() {
    let dir = yampdf::io::process_guard::TempDir::create(&std::env::temp_dir(), "worker-path-").unwrap();
    for operation in ["inspect", "split", "merge", "compose"] {
        let job = json!({
            "contractVersion": 0, "operation": operation, "inputs": [dir.path()],
            "ranges": ["1"], "sheet": "A4"
        });
        let (code, message) = answer(&job);
        assert_eq!(code, "INVALID_INPUT", "{operation}: {message}");
        assert!(message.contains("inputs[0]") && message.contains("regular file"), "{operation}: {message}");
    }
}

#[test]
fn compose_worker_and_planner_share_path_validation() {
    for input in [json!(false), json!(null), json!(42), json!("/missing/yampdf-input.pdf")] {
        let job = json!({"contractVersion": 0, "operation": "compose", "inputs": [input], "sheet": "A4"});
        let error = yampdf::execute(&job, &Default::default()).unwrap_err();
        let (code, message) = answer(&job);
        assert_eq!(code, error.code);
        assert_eq!(message, error.message);
    }
}

#[test]
fn buffered_pdf_paths_reject_oversized_sparse_files_before_reading_them() {
    let schema: serde_json::Value = serde_json::from_str(include_str!("../contract/job.schema.json")).unwrap();
    let budget = schema["x-yampdf-inline-pdf-limits"]["aggregateDecodedBytes"].as_u64().unwrap();
    let dir = yampdf::io::process_guard::TempDir::create(&std::env::temp_dir(), "worker-budget-").unwrap();
    let large = dir.path().join("large.pdf");
    let small = dir.path().join("small.pdf");
    std::fs::write(&small, b"%PDF-").unwrap();
    let file = std::fs::File::create(&large).unwrap();
    for operation in ["inspect", "split", "merge", "compose"] {
        let single = matches!(operation, "inspect" | "split");
        file.set_len(if single { budget + 1 } else { budget }).unwrap();
        let mut job = json!({
            "contractVersion": 0, "operation": operation, "ranges": ["1"], "sheet": "A4",
            "inputs": [dir.path().join("missing.pdf")]
        });
        assert_eq!(answer(&job).0, "RESOURCE_MISSING");
        job["inputs"] = if single { json!([large]) } else { json!([small, large]) };
        let (code, message) = answer(&job);
        assert_eq!(code, "INVALID_INPUT", "{operation}: {message}");
        assert!(message.contains(if single { "inputs[0]" } else { "inputs[1]" }));
        assert!(message.contains("byte limit"), "{operation}: {message}");
    }
}
