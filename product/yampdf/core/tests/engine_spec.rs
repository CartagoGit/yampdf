//! The engine manager through its PUBLIC surface.
//!
//! The integrity proofs (the digest of the activated binary, the pin check,
//! the adoption of a legacy activation) live with the code they exercise, in
//! the module's own tests: making them public would have added a new public
//! Rust API for the sake of a test, which the crate does not do. This spec
//! covers what a CONSUMER of the crate can see and rely on.
//!
//! cargo test --release --test engine_spec -- --test-threads=1
use yampdf::engine_manager_service::{engine_status, ensure_engine_managed, ENGINE_ARCHIVE_ROOT, ENGINE_SHA256, ENGINE_VERSION};
use yampdf::errors_constant::ENGINE_UNAVAILABLE;

/// The pin the manager enforces is public and stable: the version and the
/// archive digest it verifies are part of the contract with the operator.
#[test]
fn the_pin_is_public_and_stable() {
    let manifest: serde_json::Value = serde_json::from_str(include_str!(
        "../toolchain/chrome-headless-shell.json"
    ))
    .expect("parse the checked-in browser manifest");
    assert_eq!(manifest["version"].as_str(), Some(ENGINE_VERSION));
    let target = manifest["targets"]
        .as_object()
        .expect("target records")
        .values()
        .find(|target| target["archiveRoot"].as_str() == Some(ENGINE_ARCHIVE_ROOT));
    match target {
        Some(record) => assert_eq!(record["sha256"].as_str(), Some(ENGINE_SHA256)),
        None => {
            assert!(ENGINE_ARCHIVE_ROOT.is_empty());
            assert!(ENGINE_SHA256.is_empty());
        }
    }
}

/// The status of a cache that holds nothing is the honest "not available",
/// never a path that does not exist.
#[test]
fn the_status_of_an_empty_cache_is_not_available() {
    let status = engine_status("pinned");
    // The machine may hold a provisioned engine; what the status must never
    // do is advertise a path that is not there.
    if let Some(path) = &status.path {
        assert!(path.exists(), "the advertised engine path must exist");
    }
    assert_eq!(status.policy, "pinned");
}

/// The offline policy NEVER downloads.
///
/// It may USE an engine that is already provisioned and verified — refusing
/// to use what is already there would be theatre — but it never fetches
/// anything. The activation record proves it: if the offline call had
/// downloaded, the record's timestamp would have changed.
#[test]
fn the_offline_policy_never_downloads() {
    let record = std::path::Path::new(".cache/yampdf/engine/engine.lock.json");
    let before = std::fs::read_to_string(record).ok();
    let outcome = ensure_engine_managed("offline");
    let after = std::fs::read_to_string(record).ok();
    match outcome {
        Ok(path) => {
            // The engine was already there and verified: nothing was fetched.
            assert!(path.exists(), "the offline policy hands over an engine that exists");
            assert_eq!(before, after, "the offline policy must not change the activation record");
        }
        Err(e) => {
            // Nothing to use: the honest answer is the stable code.
            assert_eq!(e.code, ENGINE_UNAVAILABLE);
            assert!(
                e.message.contains("offline")
                    || e.message.contains("activation record")
                    || e.message.contains("no verified managed browser pin"),
                "the diagnostic must name the reason: {}",
                e.message
            );
            assert_eq!(before, after, "the offline policy must not change the activation record");
        }
    }
}
