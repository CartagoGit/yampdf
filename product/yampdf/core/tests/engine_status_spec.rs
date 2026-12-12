//! The status reader never EXECUTES the binary it describes.
//!
//! `engine_status` used to run `--version` on the installed engine when the
//! activation record carried no version. A status call is a READING: it must
//! not start a binary nothing has verified — that is exactly the moment an
//! attacker would want code to run. The state now names what the bytes on
//! disk are, and the version comes from the RECORD.
//!
//! cargo test --release --test engine_status_spec -- --test-threads=1
use std::fs;
use std::path::PathBuf;

use sha2::{Digest, Sha256};
use yampdf::engine_manager_service::{engine_status, EngineState, ENGINE_SHA256, ENGINE_VERSION};

/// A managed cache in a temporary home with a fake engine that WRITES A
/// MARKER when it runs.
struct ManagedCache {
    home: PathBuf,
    bin: PathBuf,
    lock: PathBuf,
}

impl ManagedCache {
    fn new(tag: &str) -> Self {
        let home = std::env::temp_dir().join(format!(
            "yampdf-status-{tag}-{:x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(home.join("core")).unwrap();
        let engine_dir = home.join(".cache/yampdf/engine");
        let tree = engine_dir.join(yampdf::engine_manager_service::ENGINE_ARCHIVE_ROOT);
        fs::create_dir_all(&tree).unwrap();
        let bin = tree.join("chrome-headless-shell");
        let marker = home.join("ran.marker");
        fs::write(
            &bin,
            format!(
                "#!/bin/sh\ntouch '{}'\necho \"Chrome Headless Shell {ENGINE_VERSION}\"\n",
                marker.display()
            ),
        )
        .unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&bin, fs::Permissions::from_mode(0o755)).unwrap();
        }
        let lock = engine_dir.join("engine.lock.json");
        Self { home, bin, lock }
    }

    fn marker(&self) -> PathBuf {
        self.home.join("ran.marker")
    }

    fn write_record(&self, version: &str, archive_sha: &str, binary_sha: Option<&str>) {
        let mut record = serde_json::json!({ "version": version, "sha256": archive_sha });
        if let Some(digest) = binary_sha {
            record["binarySha256"] = serde_json::json!(digest);
        }
        fs::write(&self.lock, serde_json::to_string_pretty(&record).unwrap()).unwrap();
    }

    fn digest_of(&self) -> String {
        let bytes = fs::read(&self.bin).unwrap();
        let mut hasher = Sha256::new();
        hasher.update(&bytes);
        let digest = hasher.finalize();
        let mut hex = String::with_capacity(digest.len() * 2);
        for byte in digest.iter() {
            hex.push_str(&format!("{byte:02x}"));
        }
        hex
    }

    fn cleanup(&self) {
        let _ = fs::remove_dir_all(&self.home);
    }
}

fn with_home<R>(cache: &ManagedCache, body: impl FnOnce() -> R) -> R {
    let previous = std::env::var("YAMPDF_HOME").ok();
    std::env::set_var("YAMPDF_HOME", &cache.home);
    let result = body();
    match previous {
        Some(value) => std::env::set_var("YAMPDF_HOME", value),
        None => std::env::remove_var("YAMPDF_HOME"),
    }
    result
}

#[test]
fn the_status_reader_never_executes_the_binary_it_describes() {
    // Every scenario of the status reader, in one test: the variable that
    // selects the managed cache is process-wide.
    //
    // 1. A status call never runs the binary — not even to learn its
    //    version.
    // 2. An installation with no record is UNVERIFIED, not verified.
    // 3. A record with no recorded digest is UNVERIFIED.
    // 4. A record that names another archive or version is CORRUPTED.
    // 5. A record that attests the pin and the digest is VERIFIED, and the
    //    version comes from the RECORD.
    let unrecorded = ManagedCache::new("unrecorded");
    let no_record = ManagedCache::new("no-record");
    let no_digest = ManagedCache::new("no-digest");
    let other_archive = ManagedCache::new("other-archive");
    let verified = ManagedCache::new("verified");

    with_home(&unrecorded, || {
        unrecorded.write_record(ENGINE_VERSION, ENGINE_SHA256, None);
        let status = engine_status("pinned");
        assert_eq!(
            status.state,
            EngineState::Unverified,
            "a record with no recorded digest proves nothing about the bytes on disk"
        );
        assert_eq!(status.version.as_deref(), Some(ENGINE_VERSION));
        assert!(
            !unrecorded.marker().exists(),
            "the status reader must NOT execute the binary it describes"
        );
    });

    with_home(&no_record, || {
        let status = engine_status("pinned");
        assert_eq!(
            status.state,
            EngineState::Unverified,
            "an installation with no activation record is unproven"
        );
        assert!(
            !no_record.marker().exists(),
            "the status reader must NOT execute the binary it describes"
        );
    });

    with_home(&no_digest, || {
        no_digest.write_record(ENGINE_VERSION, ENGINE_SHA256, None);
        let status = engine_status("pinned");
        assert_eq!(status.state, EngineState::Unverified);
        assert!(
            !no_digest.marker().exists(),
            "the status reader must NOT execute the binary it describes"
        );
    });

    with_home(&other_archive, || {
        other_archive.write_record(ENGINE_VERSION, &"0".repeat(64), Some(&other_archive.digest_of()));
        let status = engine_status("pinned");
        assert_eq!(
            status.state,
            EngineState::Corrupted,
            "a record that names another archive is not the pinned installation"
        );
        assert!(
            !other_archive.marker().exists(),
            "the status reader must NOT execute the binary it describes"
        );
    });

    with_home(&verified, || {
        let digest = verified.digest_of();
        verified.write_record(ENGINE_VERSION, ENGINE_SHA256, Some(&digest));
        let status = engine_status("pinned");
        // The status COMPARED the bytes on disk with the digest the record
        // carries: they are the bytes that were verified at activation, so
        // the state is `verified` — and the binary never ran.
        assert_eq!(
            status.state,
            EngineState::Verified,
            "the status must report the bytes it compared"
        );
        assert_eq!(status.version.as_deref(), Some(ENGINE_VERSION));
        assert!(status.available);
        assert!(
            !verified.marker().exists(),
            "the status reader must NOT execute the binary it describes"
        );
        // The state is part of the machine-readable answer.
        let json = status.to_json();
        assert_eq!(json["state"], serde_json::json!("verified"));
    });

    // An installation that was verified at activation and whose CONTENT
    // changed since is CORRUPTED, not verified: the status compares the
    // bytes, and the bytes are not the ones that were verified.
    let tampered = ManagedCache::new("tampered");
    with_home(&tampered, || {
        let digest = tampered.digest_of();
        tampered.write_record(ENGINE_VERSION, ENGINE_SHA256, Some(&digest));
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
        // The binary is replaced in place: the same size, the same
        // modification time, different bytes.
        let bytes = fs::read(&tampered.bin).unwrap();
        let mut changed = bytes.clone();
        changed.push(b'\n');
        fs::write(&tampered.bin, &changed).unwrap();
        let status = engine_status("pinned");
        assert_eq!(
            status.state,
            EngineState::Corrupted,
            "an installation whose bytes changed since activation must be corrupted"
        );
        assert!(
            !tampered.marker().exists(),
            "the status reader must NOT execute the binary it describes"
        );
        assert_eq!(status.to_json()["state"], serde_json::json!("corrupted"));
    });
    tampered.cleanup();

    for cache in [&unrecorded, &no_record, &no_digest, &other_archive, &verified] {
        cache.cleanup();
    }
}

#[test]
fn the_status_of_a_missing_engine_says_missing() {
    // Nothing installed is not an error: the status says so.
    let empty = ManagedCache::new("empty");
    fs::remove_dir_all(empty.bin.parent().unwrap()).unwrap();
    with_home(&empty, || {
        let status = engine_status("pinned");
        assert_eq!(status.state, EngineState::Missing);
        assert!(!status.available);
        assert_eq!(status.version, None);
    });
    empty.cleanup();
}
