//! Every worker operation checks the contract version.
//!
//! The render operations reach the planner, which checks the version. The
//! operations that answer on their own — the inspection, the merge, the
//! split, the composition — did not, so a client that speaks another
//! version got answers for requests it does not understand.
//!
//! cargo test --release --test worker_contract_spec -- --test-threads=1
use serde_json::{json, Value};
use yampdf::transport::worker_service::handle;

/// The diagnostic a frame carries, when the frame is a refusal.
fn refusal(line: &str) -> (String, String) {
    let frame = handle(line, None);
    // The frame is: 4B BE header length, the JSON header, the payload.
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: Value =
        serde_json::from_slice(&frame[4..4 + len]).expect("the header must be JSON");
    (
        header["code"].as_str().unwrap_or_default().to_string(),
        header["message"].as_str().unwrap_or_default().to_string(),
    )
}

/// A REAL one-page PDF, with a cross-reference table the parser accepts.
///
/// The version is refused BEFORE the document is read, so the document
/// never has to be a real one — except where the test asserts that a job
/// of the right version is ANSWERED.
fn minimal_pdf() -> Vec<u8> {
    // The header comes first: the cross-reference offsets are absolute.
    let mut out: Vec<u8> = b"%PDF-1.4\n".to_vec();
    let mut offsets: Vec<usize> = Vec::new();
    for (index, body) in [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>",
    ]
    .iter()
    .enumerate()
    {
        offsets.push(out.len());
        out.extend_from_slice(format!("{} 0 obj\n{}\nendobj\n", index + 1, body).as_bytes());
    }
    let xref_at = out.len();
    out.extend_from_slice(format!("xref\n0 {}\n", offsets.len() + 1).as_bytes());
    out.extend_from_slice(b"0000000000 65535 f \n");
    for offset in &offsets {
        out.extend_from_slice(format!("{:010} 00000 n \n", offset).as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            offsets.len() + 1,
            xref_at
        )
        .as_bytes(),
    );
    out
}

/// The operations that answer on their own, with a body that does not need
/// the engine: the inspection of a file that exists.
fn a_job_per_operation() -> Vec<(&'static str, String)> {
    let dir = std::env::temp_dir().join(format!("yampdf-worker-contract-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the temp dir must exist");
    let pdf = dir.join("doc.pdf");
    std::fs::write(&pdf, minimal_pdf()).expect("the file must be written");
    let path = pdf.to_string_lossy().to_string();
    vec![
        ("inspect", json!({"contractVersion":0,"operation":"inspect","inputs":[path.clone()]}).to_string()),
        ("merge", json!({"contractVersion":0,"operation":"merge","inputs":[path.clone()]}).to_string()),
        ("split", json!({"contractVersion":0,"operation":"split","inputs":[path.clone()],"ranges":["1"]}).to_string()),
        ("compose", json!({"contractVersion":0,"operation":"compose","inputs":[path.clone()],"sheet":"A4"}).to_string()),
        ("render", json!({"contractVersion":0,"operation":"render","html":"<p>x</p>"}).to_string()),
        ("renderBatch", json!({"contractVersion":0,"operation":"renderBatch","documents":[{"html":"<p>x</p>"}]}).to_string()),
        ("repeat", json!({"contractVersion":0,"operation":"repeat","html":"<p>x</p>","repeat":{"count":2}}).to_string()),
    ]
}

#[test]
fn a_job_of_another_version_is_refused_by_every_operation() {
    for (op, job) in a_job_per_operation() {
        // The same job, speaking another version.
        let mut wrong: Value = serde_json::from_str(&job).expect("the job must be JSON");
        wrong["contractVersion"] = json!(999);
        let (code, message) = refusal(&wrong.to_string());
        assert_eq!(
            code, "INVALID_INPUT",
            "the {op} operation must refuse a job of another version, not answer it"
        );
        assert!(
            message.contains("contractVersion"),
            "the refusal must name what is wrong: {message}"
        );
        // And a job that declares NO version is refused too: the caller
        // did not say which language it speaks.
        let mut none: Value = serde_json::from_str(&job).expect("the job must be JSON");
        none.as_object_mut().expect("the job must be an object").remove("contractVersion");
        let (code, _) = refusal(&none.to_string());
        assert_eq!(
            code, "INVALID_INPUT",
            "the {op} operation must refuse a job that declares no version"
        );
    }
}

#[test]
fn a_job_of_the_right_version_is_answered() {
    // The check must not refuse the jobs the bindings send: the inspection
    // of a real file answers with the inspection, whatever it holds.
    let dir = std::env::temp_dir().join(format!("yampdf-worker-contract-ok-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the temp dir must exist");
    let pdf = dir.join("doc.pdf");
    std::fs::write(&pdf, minimal_pdf()).expect("the file must be written");
    let path = pdf.to_string_lossy().to_string();
    let job = json!({"contractVersion":0,"operation":"inspect","inputs":[path]}).to_string();
    let frame = handle(&job, None);
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: Value =
        serde_json::from_slice(&frame[4..4 + len]).expect("the header must be JSON");
    assert_eq!(
        header["ok"].as_bool(),
        Some(true),
        "a job of the right version must be answered, not refused: {header}"
    );
}

#[test]
fn the_save_is_a_transport_operation_and_declares_no_version() {
    // The save carries bytes and a path, not a job: it declares no
    // version, and the check must not refuse it for that.
    let frame = handle(
        &json!({"operation":"save","path":"/tmp/yampdf-worker-contract-save.pdf","bytesBase64":""}).to_string(),
        None,
    );
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: Value =
        serde_json::from_slice(&frame[4..4 + len]).expect("the header must be JSON");
    // The save itself fails (the bytes are empty), but it must NOT fail
    // with a refusal about the contract version.
    if header["ok"].as_bool() == Some(false) {
        let message = header["message"].as_str().unwrap_or_default();
        assert!(
            !message.contains("contractVersion"),
            "the save must not be refused for the contract version: {message}"
        );
    }
}
