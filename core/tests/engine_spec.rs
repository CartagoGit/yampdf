//! Engine integrity — an INSTALLED engine is verified against the pin.
//!
//! The download path proves the archive. These tests prove the tree that
//! is actually on disk: the activation record must attest the pinned
//! archive and version, the binary must report the pinned version, and the
//! digest of the activated binary must match the one recorded at
//! activation.
//!
//! cargo test --release --test engine_spec -- --test-threads=1
use std::fs;
use std::path::{Path, PathBuf};

use yampdf::engine_manager_service::{
    verify_installed_at, ENGINE_SHA256, ENGINE_VERSION,
};
use yampdf::errors_constant::{ENGINE_UNAVAILABLE, ENGINE_VERSION_MISMATCH, SECURITY_POLICY};

fn temp_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "yampdf-engine-{tag}-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

/// A fake engine binary that reports a version, like the real one does.
fn fake_engine(dir: &Path, reported: &str) -> PathBuf {
    let bin = dir.join("chrome-headless-shell");
    fs::write(
        &bin,
        format!("#!/bin/sh\necho \"Chrome Headless Shell {reported}\"\n"),
    )
    .unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&bin, fs::Permissions::from_mode(0o755)).unwrap();
    }
    bin
}

fn write_lock(dir: &Path, value: serde_json::Value) -> PathBuf {
    let lock = dir.join("engine.lock.json");
    fs::write(&lock, serde_json::to_string_pretty(&value).unwrap()).unwrap();
    lock
}

#[test]
fn file_digest_matches_the_known_sha256_of_abc() {
    let dir = temp_dir("digest");
    let f = dir.join("abc");
    fs::write(&f, b"abc").unwrap();
    assert_eq!(
        yampdf::engine_manager_service::file_digest(&f).unwrap(),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn installed_engine_must_report_the_pinned_version() {
    let dir = temp_dir("verify");
    let bin = fake_engine(&dir, ENGINE_VERSION);
    let lock = write_lock(
        &dir,
        serde_json::json!({"version": ENGINE_VERSION, "sha256": ENGINE_SHA256}),
    );
    assert!(verify_installed_at(&bin, &lock).is_ok());

    // A binary that reports another version is refused.
    let other = fake_engine(&dir, "1.2.3.4");
    let e = verify_installed_at(&other, &lock).unwrap_err();
    assert_eq!(e.code, ENGINE_VERSION_MISMATCH);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn installed_engine_from_another_pin_is_refused() {
    let dir = temp_dir("pin");
    let bin = fake_engine(&dir, ENGINE_VERSION);
    let lock = write_lock(
        &dir,
        serde_json::json!({"version": ENGINE_VERSION, "sha256": "0".repeat(64)}),
    );
    let e = verify_installed_at(&bin, &lock).unwrap_err();
    assert_eq!(e.code, ENGINE_VERSION_MISMATCH);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_replaced_engine_is_refused_by_its_digest() {
    let dir = temp_dir("tamper");
    let bin = fake_engine(&dir, ENGINE_VERSION);
    let lock = write_lock(
        &dir,
        serde_json::json!({
            "version": ENGINE_VERSION,
            "sha256": ENGINE_SHA256,
            "binarySha256": "0".repeat(64),
        }),
    );
    let e = verify_installed_at(&bin, &lock).unwrap_err();
    assert_eq!(e.code, SECURITY_POLICY);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_legacy_activation_is_adopted_once_and_then_enforced() {
    let dir = temp_dir("adopt");
    let bin = fake_engine(&dir, ENGINE_VERSION);
    let lock = write_lock(
        &dir,
        serde_json::json!({"version": ENGINE_VERSION, "sha256": ENGINE_SHA256}),
    );
    // First run: the digest is recorded.
    assert!(verify_installed_at(&bin, &lock).is_ok());
    let recorded = fs::read_to_string(&lock).unwrap();
    assert!(
        recorded.contains("binarySha256"),
        "the digest must be recorded: {recorded}"
    );
    // Second run: unchanged engine passes.
    assert!(verify_installed_at(&bin, &lock).is_ok());
    // A replaced engine is now refused.
    fs::write(
        &bin,
        format!("#!/bin/sh\necho \"Chrome Headless Shell {ENGINE_VERSION}\" # tampered\n"),
    )
    .unwrap();
    let e = verify_installed_at(&bin, &lock).unwrap_err();
    assert_eq!(e.code, SECURITY_POLICY);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn an_engine_without_activation_record_is_refused() {
    let dir = temp_dir("nolock");
    let bin = fake_engine(&dir, ENGINE_VERSION);
    let lock = dir.join("engine.lock.json");
    let e = verify_installed_at(&bin, &lock).unwrap_err();
    assert_eq!(e.code, ENGINE_UNAVAILABLE);
    let _ = fs::remove_dir_all(&dir);
}
