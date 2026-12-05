//! The engine trust boundary — the binary is PROVEN before it RUNS.
//!
//! A tampered engine must never be executed: the digest is compared with the
//! recorded one FIRST, and only a binary that matches is run. An activation
//! record that carries no recorded digest proves nothing about the bytes on
//! disk, so it is refused as unproven — never adopted on first use.
//!
//! The proof runs through the PUBLIC surface (`yampdf::engine_service`),
//! because the guarantee is about what the renderer may run, not about an
//! internal helper: a private helper that only a test can reach proves
//! nothing about the product.
//!
//! cargo test --release --test engine_trust_spec -- --test-threads=1
use std::fs;
use std::path::PathBuf;

use sha2::{Digest, Sha256};
use yampdf::engine_service::ensure_engine;

/// A managed cache in a temporary home: `home/core` (so YAMPDF_HOME is
/// accepted), `home/.cache/yampdf/engine/<binary>` and its activation
/// record beside it.
struct ManagedCache {
    home: PathBuf,
    bin: PathBuf,
    lock: PathBuf,
}

impl ManagedCache {
    /// Build the cache with a fake engine that WRITES A MARKER when it runs,
    /// so the test can prove whether the binary was executed or only
    /// inspected.
    fn new(tag: &str, reported: &str) -> Self {
        let home = std::env::temp_dir().join(format!(
            "yampdf-trust-{tag}-{:x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(home.join("core")).unwrap();
        let engine_dir = home.join(".cache/yampdf/engine");
        let tree = engine_dir.join("chrome-headless-shell-linux64");
        fs::create_dir_all(&tree).unwrap();
        let bin = tree.join("chrome-headless-shell");
        let marker = home.join("ran.marker");
        fs::write(
            &bin,
            format!(
                "#!/bin/sh\ntouch '{}'\necho \"Chrome Headless Shell {reported}\"\n",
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

    /// The activation record: the pinned archive, the pinned version and the
    /// digest of the binary that is on disk.
    fn write_record(&self, binary_sha: Option<&str>, archive_sha: &str) {
        self.write_record_with_fingerprint(binary_sha, archive_sha, false);
    }

    /// The record the activation writes: the digest AND the file's size and
    /// modification time.
    ///
    /// The fingerprint was a shortcut that skipped the digest comparison,
    /// and it is exactly what the tampering test has to defeat.
    fn write_record_with_fingerprint(
        &self,
        binary_sha: Option<&str>,
        archive_sha: &str,
        with_fingerprint: bool,
    ) {
        let mut record = serde_json::json!({
            "version": yampdf::engine_manager_service::ENGINE_VERSION,
            "sha256": archive_sha,
        });
        if let Some(digest) = binary_sha {
            record["binarySha256"] = serde_json::json!(digest);
        }
        if with_fingerprint {
            let meta = fs::metadata(&self.bin).unwrap();
            let mtime = meta
                .modified()
                .unwrap()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap();
            record["binaryFingerprint"] = serde_json::json!({
                "bytes": meta.len(),
                "mtimeNanos": mtime.as_nanos().to_string(),
            });
        }
        fs::write(&self.lock, serde_json::to_string_pretty(&record).unwrap()).unwrap();
    }

    /// The SHA-256 of the binary on disk, computed with the SAME crate the
    /// core uses.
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

/// Run `body` with YAMPDF_HOME pointing at the cache.
///
/// The variable is process-wide, so every scenario that depends on it lives
/// in ONE test and runs sequentially.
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
fn the_engine_is_proven_before_it_runs_and_never_trusted_on_first_use() {
    // Every scenario of the trust boundary, in one test: the variable that
    // selects the managed cache is process-wide.
    //
    // 1. A tampered engine is refused BEFORE it is executed.
    // 2. An activation record with no recorded digest is refused as
    //    unproven, and the record is NOT rewritten (no trust on first use).
    // 3. An engine from another archive is refused before it is executed.
    // 4. A verified engine is accepted and does run.
    // 5. An engine with no activation record at all is refused.
    let tampered = ManagedCache::new("tampered", yampdf::engine_manager_service::ENGINE_VERSION);
    let unproven = ManagedCache::new("unproven", yampdf::engine_manager_service::ENGINE_VERSION);
    let other_archive =
        ManagedCache::new("other-archive", yampdf::engine_manager_service::ENGINE_VERSION);
    let verified = ManagedCache::new("verified", yampdf::engine_manager_service::ENGINE_VERSION);
    let no_record = ManagedCache::new("no-record", yampdf::engine_manager_service::ENGINE_VERSION);

    with_home(&tampered, || {
        tampered.write_record(Some(&"0".repeat(64)), yampdf::engine_manager_service::ENGINE_SHA256);
        let e = ensure_engine("pinned").expect_err("a tampered engine must be refused");
        assert_eq!(e.code, "SECURITY_POLICY");
        assert!(
            !tampered.marker().exists(),
            "the tampered engine must not be executed before its digest is compared"
        );
    });

    with_home(&unproven, || {
        unproven.write_record(None, yampdf::engine_manager_service::ENGINE_SHA256);
        let e = ensure_engine("pinned").expect_err("an unproven engine must be refused");
        assert_eq!(e.code, "SECURITY_POLICY");
        assert!(
            e.message.contains("no recorded binary digest"),
            "the error must name the cause: {}",
            e.message
        );
        assert!(!unproven.marker().exists(), "an unproven engine must not be executed");
        let raw = fs::read_to_string(&unproven.lock).unwrap();
        assert!(
            !raw.contains("binarySha256"),
            "a refused activation must not adopt the digest: {raw}"
        );
    });

    with_home(&other_archive, || {
        other_archive.write_record(
            Some(&other_archive.digest_of()),
            &"0".repeat(64),
        );
        let e = ensure_engine("pinned").expect_err("an engine from another archive must be refused");
        assert_ne!(e.code, "SECURITY_POLICY", "the archive mismatch is its own code");
        assert!(!other_archive.marker().exists(), "an engine from another archive must not run");
    });

    with_home(&verified, || {
        let digest = verified.digest_of();
        verified.write_record(Some(&digest), yampdf::engine_manager_service::ENGINE_SHA256);
        let path = ensure_engine("pinned").expect("a verified engine is accepted");
        assert_eq!(path, verified.bin);
        assert!(
            verified.marker().exists(),
            "a verified engine is executed to confirm the version it reports"
        );
    });

    with_home(&no_record, || {
        let e = ensure_engine("pinned").expect_err("an engine with no record must be refused");
        assert_eq!(e.code, "ENGINE_UNAVAILABLE");
        assert!(!no_record.marker().exists(), "an engine with no record must not run");
    });

    for cache in [&tampered, &unproven, &other_archive, &verified, &no_record] {
        cache.cleanup();
    }
}

#[test]
fn an_operator_override_stays_an_explicit_approval() {
    // The operator named this binary: an explicit approval, not a managed
    // cache. It is used as it is — and the resolution says so.
    let dir = std::env::temp_dir().join(format!(
        "yampdf-override-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    let bin = dir.join("chrome-headless-shell");
    fs::write(&bin, "#!/bin/sh\necho \"Chrome Headless Shell 158.0.8127.107\"\n").unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&bin, fs::Permissions::from_mode(0o755)).unwrap();
    }
    let previous = std::env::var("YAMPDF_ENGINE").ok();
    std::env::set_var("YAMPDF_ENGINE", &bin);
    let resolved = ensure_engine("pinned");
    match previous {
        Some(value) => std::env::set_var("YAMPDF_ENGINE", value),
        None => std::env::remove_var("YAMPDF_ENGINE"),
    }
    let path = resolved.expect("an explicit operator approval is honoured");
    assert_eq!(path, bin);
    let _ = fs::remove_dir_all(&dir);
}

/// The digest is ALWAYS compared — a shortcut that skips it is a hole.
///
/// The optimization that was tried kept the file's size and modification
/// time in the activation record and skipped the digest comparison when
/// both matched. That is a TOCTOU weakness: whoever replaces the binary
/// can restore its modification time, so the comparison that would have
/// caught it never runs. This test replaces the binary IN PLACE, keeping
/// its size and its modification time, and the engine must still be
/// refused.
#[test]
fn a_tampered_engine_is_refused_even_when_its_size_and_time_are_unchanged() {
    let cache = ManagedCache::new("same-fingerprint", yampdf::engine_manager_service::ENGINE_VERSION);
    // The record attests the engine as it is NOW — digest, size and
    // modification time, exactly as the activation writes it.
    let digest = cache.digest_of();
    cache.write_record_with_fingerprint(
        Some(&digest),
        yampdf::engine_manager_service::ENGINE_SHA256,
        true,
    );
    let size_before = fs::metadata(&cache.bin).unwrap().len();
    let time_before = fs::metadata(&cache.bin).unwrap().modified().unwrap();

    // Replace the binary with the SAME SIZE and the SAME modification time:
    // a byte is changed and the length is restored, so only the digest can
    // tell the difference.
    let original = fs::read(&cache.bin).unwrap();
    let mut tampered = original.clone();
    tampered[0] = b'X';
    fs::write(&cache.bin, &tampered).unwrap();
    // Restore the size and the timestamp exactly.
    fs::write(&cache.bin, &tampered).unwrap();
    let file = fs::OpenOptions::new().write(true).open(&cache.bin).unwrap();
    file.set_len(size_before).unwrap();
    drop(file);
    filetime_restore(&cache.bin, time_before);
    assert_eq!(
        fs::metadata(&cache.bin).unwrap().len(),
        size_before,
        "the size must be unchanged"
    );
    assert_eq!(
        fs::metadata(&cache.bin).unwrap().modified().unwrap(),
        time_before,
        "the modification time must be unchanged"
    );

    with_home(&cache, || {
        let e = ensure_engine("pinned").expect_err("a tampered engine must be refused");
        assert_eq!(e.code, "SECURITY_POLICY");
        assert!(
            !cache.marker().exists(),
            "the tampered engine must not be executed"
        );
    });
    cache.cleanup();
}

/// Restore a file's modification time (the shortcut the audit found).
fn filetime_restore(path: &std::path::Path, time: std::time::SystemTime) {
    // The modification time is set with the `touch -d` syscall through the
    // shell: the test only needs the file to LOOK untouched.
    let secs = time
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs();
    let nanos = time
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .subsec_nanos();
    let stamp = format!("@{secs}.{nanos:09}");
    let _ = std::process::Command::new("touch")
        .arg("-d")
        .arg(&stamp)
        .arg(path)
        .status();
}
