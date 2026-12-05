//! The worker exposes the CORE's atomic save.
//!
//! The save is a transport operation: it takes bytes and a path, and it
//! calls `yampdf::save_service::save`, so the guarantee the core proves
//! (an exclusive create: no overwrite, no partial file) is the guarantee
//! every consumer gets. There is no second implementation to drift.
//!
//! cargo test --release --test worker_save_spec -- --test-threads=1
use std::fs;
use std::path::PathBuf;

use yampdf::worker_service::handle;

fn temp_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "yampdf-worker-save-{tag}-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn b64(bytes: &[u8]) -> String {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

/// The frame the worker answers with, decoded back into its header.
fn header_of(frame: &[u8]) -> serde_json::Value {
    // 4-byte big-endian length, then the JSON header, then the payload.
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let json = std::str::from_utf8(&frame[4..4 + len]).expect("the header must be UTF-8");
    serde_json::from_str(json).expect("the header must be JSON")
}

fn save_job(path: &str, bytes: &[u8], overwrite: bool) -> String {
    serde_json::json!({
        "operation": "save",
        "path": path,
        "bytesBase64": b64(bytes),
        "overwrite": overwrite,
    })
    .to_string()
}

#[test]
fn the_worker_writes_through_the_core_save() {
    let dir = temp_dir("write");
    let target = dir.join("out.pdf");
    let frame = handle(
        &save_job(target.to_str().unwrap(), b"%PDF-1.7 the bytes", false),
        None,
    );
    let header = header_of(&frame);
    assert_eq!(header["ok"], serde_json::json!(true), "the save must succeed");
    assert_eq!(fs::read(&target).unwrap(), b"%PDF-1.7 the bytes");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_refused_overwrite_keeps_the_existing_file() {
    let dir = temp_dir("refuse");
    let target = dir.join("out.pdf");
    fs::write(&target, b"the original bytes").unwrap();

    let frame = handle(
        &save_job(target.to_str().unwrap(), b"the new bytes", false),
        None,
    );
    let header = header_of(&frame);
    assert_eq!(header["ok"], serde_json::json!(false), "the save must be refused");
    assert_eq!(header["code"], serde_json::json!("IO_ERROR"));
    // The existing file is untouched: the guarantee is the core's.
    assert_eq!(fs::read(&target).unwrap(), b"the original bytes");

    // With the explicit approval the file IS replaced.
    let frame = handle(
        &save_job(target.to_str().unwrap(), b"the new bytes", true),
        None,
    );
    let header = header_of(&frame);
    assert_eq!(header["ok"], serde_json::json!(true));
    assert_eq!(fs::read(&target).unwrap(), b"the new bytes");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_missing_directory_is_refused_with_the_stable_code() {
    let dir = temp_dir("nodir");
    let target = dir.join("missing/out.pdf");
    let frame = handle(
        &save_job(target.to_str().unwrap(), b"bytes", false),
        None,
    );
    let header = header_of(&frame);
    assert_eq!(header["ok"], serde_json::json!(false));
    assert_eq!(header["code"], serde_json::json!("RESOURCE_MISSING"));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn bytes_that_are_not_base64_are_refused() {
    let dir = temp_dir("badbytes");
    let target = dir.join("out.pdf");
    let job = serde_json::json!({
        "operation": "save",
        "path": target.to_str().unwrap(),
        "bytesBase64": "not base64 at all !!",
        "overwrite": false,
    })
    .to_string();
    let frame = handle(&job, None);
    let header = header_of(&frame);
    assert_eq!(header["ok"], serde_json::json!(false));
    assert_eq!(header["code"], serde_json::json!("INVALID_INPUT"));
    assert!(!target.exists(), "nothing may be written when the bytes are invalid");
    let _ = fs::remove_dir_all(&dir);
}
