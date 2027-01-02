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
//! cargo test --release --test engine_trust_spec
use std::ffi::OsString;
use std::fs;
use std::io::{Cursor, Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use yampdf::engine_manager_service::{engine_status, ensure_engine_managed, EngineState};
use yampdf::engine_service::ensure_engine;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

static ENGINE_TRUST_ENV: Mutex<()> = Mutex::new(());

fn lock_test_environment() -> MutexGuard<'static, ()> {
    ENGINE_TRUST_ENV
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(digest.len() * 2);
    for byte in digest {
        hex.push_str(&format!("{byte:02x}"));
    }
    hex
}

struct EnvironmentGuard {
    name: &'static str,
    previous: Option<OsString>,
}

impl EnvironmentGuard {
    fn set(name: &'static str, value: impl AsRef<std::ffi::OsStr>) -> Self {
        let previous = std::env::var_os(name);
        std::env::set_var(name, value);
        Self { name, previous }
    }

    fn remove(name: &'static str) -> Self {
        let previous = std::env::var_os(name);
        std::env::remove_var(name);
        Self { name, previous }
    }
}

impl Drop for EnvironmentGuard {
    fn drop(&mut self) {
        match self.previous.take() {
            Some(value) => std::env::set_var(self.name, value),
            None => std::env::remove_var(self.name),
        }
    }
}

struct ArchiveServer {
    url: String,
    requests: Arc<AtomicUsize>,
    stale_marker_observed: Arc<AtomicBool>,
    download_without_lock: Arc<AtomicBool>,
    stop: Arc<AtomicBool>,
    handle: Option<thread::JoinHandle<()>>,
}

impl ArchiveServer {
    fn start(archive: Vec<u8>, stale_marker: PathBuf, provisioning_lock: PathBuf) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("the archive server must bind");
        listener
            .set_nonblocking(true)
            .expect("the archive server must be nonblocking");
        let url = format!("http://{}/engine.zip", listener.local_addr().unwrap());
        let requests = Arc::new(AtomicUsize::new(0));
        let stale_marker_observed = Arc::new(AtomicBool::new(false));
        let download_without_lock = Arc::new(AtomicBool::new(false));
        let stop = Arc::new(AtomicBool::new(false));
        let requests_in_server = Arc::clone(&requests);
        let stale_marker_in_server = Arc::clone(&stale_marker_observed);
        let lock_in_server = Arc::clone(&download_without_lock);
        let stop_in_server = Arc::clone(&stop);
        let handle = thread::spawn(move || {
            loop {
                if stop_in_server.load(Ordering::Relaxed) {
                    break;
                }
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        let mut request = [0_u8; 8192];
                        let _ = stream.read(&mut request);
                        requests_in_server.fetch_add(1, Ordering::Relaxed);
                        if stale_marker.exists() {
                            stale_marker_in_server.store(true, Ordering::Relaxed);
                        }
                        if !provisioning_lock.exists() {
                            lock_in_server.store(true, Ordering::Relaxed);
                        }
                        let header = format!(
                            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                            archive.len()
                        );
                        let _ = stream.write_all(header.as_bytes());
                        let _ = stream.write_all(&archive);
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(5));
                    }
                    Err(_) => break,
                }
            }
        });
        Self {
            url,
            requests,
            stale_marker_observed,
            download_without_lock,
            stop,
            handle: Some(handle),
        }
    }

    fn request_count(&self) -> usize {
        self.requests.load(Ordering::Relaxed)
    }

    fn stop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(handle) = self.handle.take() {
            handle.join().expect("the archive server must stop");
        }
    }
}

impl Drop for ArchiveServer {
    fn drop(&mut self) {
        self.stop();
    }
}

fn verified_engine_archive(repaired_marker: &Path) -> Vec<u8> {
    let script = format!(
        "#!/bin/sh\ntouch '{}'\necho \"Chrome Headless Shell {}\"\n",
        repaired_marker.display(),
        yampdf::engine_manager_service::ENGINE_VERSION
    );
    let mut archive = ZipWriter::new(Cursor::new(Vec::new()));
    archive
        .start_file(
            format!("{}/{}", yampdf::engine_manager_service::ENGINE_ARCHIVE_ROOT, yampdf::engine_manager_service::ENGINE_EXECUTABLE),
            SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Stored)
                .unix_permissions(0o755),
        )
        .expect("the fake engine entry must start");
    archive
        .write_all(script.as_bytes())
        .expect("the fake engine must be written");
    archive.finish().expect("the fake archive must finish").into_inner()
}

fn lifecycle_markers(root: &Path, prefix: &str) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };
    let mut markers: Vec<PathBuf> = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with(prefix))
        })
        .collect();
    markers.sort();
    markers
}

fn wait_for_lifecycle_markers(root: &Path, prefix: &str, count: usize) -> Vec<PathBuf> {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let markers = lifecycle_markers(root, prefix);
        if markers.len() >= count {
            return markers;
        }
        assert!(
            Instant::now() < deadline,
            "timed out waiting for {count} {prefix} markers; found {}",
            markers.len()
        );
        thread::sleep(Duration::from_millis(5));
    }
}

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
        let tree = engine_dir.join(yampdf::engine_manager_service::ENGINE_ARCHIVE_ROOT);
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
        sha256_hex(&fs::read(&self.bin).unwrap())
    }

    fn cleanup(&self) {
        let _ = fs::remove_dir_all(&self.home);
    }
}

/// Run `body` against the selected cache, restoring its environment on unwind.
fn with_home<R>(cache: &ManagedCache, body: impl FnOnce() -> R) -> R {
    let _home = EnvironmentGuard::set("YAMPDF_HOME", &cache.home);
    body()
}

/// The selector can only add a refusal for the exact current pin.
fn with_revoked_pin<R>(body: impl FnOnce() -> R) -> R {
    let _revoked_pin = EnvironmentGuard::set(
        "YAMPDF_TEST_REVOKE_ENGINE_PIN",
        yampdf::engine_manager_service::ENGINE_VERSION,
    );
    body()
}

#[test]
fn the_engine_is_proven_before_it_runs_and_never_trusted_on_first_use() {
    let _environment = lock_test_environment();
    // Keep the trust-boundary scenarios ordered while they share this cache.
    //
    // 1. A tampered engine is refused BEFORE it is executed.
    // 2. An activation record with no recorded digest is refused as
    //    unproven, and the record is NOT rewritten (no trust on first use).
    // 3. A revoked pin is refused even when the installed bytes are valid.
    // 4. An engine from another archive is refused before it is executed.
    // 5. A verified engine is accepted and does run.
    // 6. An engine with no activation record at all is refused.
    let tampered = ManagedCache::new("tampered", yampdf::engine_manager_service::ENGINE_VERSION);
    let unproven = ManagedCache::new("unproven", yampdf::engine_manager_service::ENGINE_VERSION);
    let revoked = ManagedCache::new("revoked", yampdf::engine_manager_service::ENGINE_VERSION);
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

    with_home(&revoked, || {
        revoked.write_record(
            Some(&revoked.digest_of()),
            yampdf::engine_manager_service::ENGINE_SHA256,
        );
        with_revoked_pin(|| {
            let e = ensure_engine("pinned").expect_err("a revoked pin must be refused");
            assert_eq!(e.code, "SECURITY_POLICY");
            assert!(
                e.message.contains("is revoked"),
                "the error must name the revocation: {}",
                e.message
            );
            assert!(
                !revoked.marker().exists(),
                "a revoked pin must not be executed, even with a valid digest"
            );
        });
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

    for cache in [
        &tampered,
        &unproven,
        &revoked,
        &other_archive,
        &verified,
        &no_record,
    ] {
        cache.cleanup();
    }
}

#[test]
fn concurrent_invalid_cache_repair_happens_once_under_the_lock() {
    let _environment = lock_test_environment();
    let cache = ManagedCache::new("concurrent-repair", yampdf::engine_manager_service::ENGINE_VERSION);
    let repaired_marker = cache.home.join("repaired.marker");
    let archive = verified_engine_archive(&repaired_marker);
    let archive_sha = sha256_hex(&archive);
    cache.write_record(Some(&"0".repeat(64)), &archive_sha);
    let lifecycle = cache.home.join("lifecycle");
    let provisioning_lock = cache.home.join(".cache/yampdf/engine/.lock");
    let mut server = ArchiveServer::start(
        archive,
        cache.marker(),
        provisioning_lock.clone(),
    );

    with_home(&cache, || {
        let _url = EnvironmentGuard::set("YAMPDF_ENGINE_URL", &server.url);
        let _digest = EnvironmentGuard::set("YAMPDF_ENGINE_SHA256", &archive_sha);
        let _lifecycle =
            EnvironmentGuard::set("YAMPDF_TEST_ENGINE_LIFECYCLE_DIR", &lifecycle);

        let (first_outcome, second_outcome) = thread::scope(|callers| {
            let first = callers.spawn(|| ensure_engine_managed("pinned"));
            let second = callers.spawn(|| ensure_engine_managed("pinned"));

            let invalid_observations =
                wait_for_lifecycle_markers(&lifecycle, "invalid-cache-", 2);
            assert_eq!(
                invalid_observations.len(),
                2,
                "both callers must observe the invalid cache before either repairs it"
            );
            for marker in invalid_observations {
                let evidence: serde_json::Value =
                    serde_json::from_slice(&fs::read(marker).unwrap()).unwrap();
                assert_eq!(
                    evidence["provisioningLockPresent"],
                    false,
                    "the shared observation happens before provisioning acquires the lock"
                );
            }
            fs::write(lifecycle.join("release-invalid-cache"), b"").unwrap();

            let first_outcome = first.join();
            let second_outcome = second.join();
            (first_outcome, second_outcome)
        });

        let first_path = first_outcome
            .expect("the first caller must return")
            .expect("the first caller must repair the engine");
        let second_path = second_outcome
            .expect("the second caller must return")
            .expect("the second caller must use the repaired engine");
        assert_eq!(first_path, cache.bin);
        assert_eq!(second_path, cache.bin);

        let purges = lifecycle_markers(&lifecycle, "purge-");
        assert_eq!(
            purges.len(),
            1,
            "one caller must purge the invalid cache; the waiter must re-use its repair"
        );
        let purge_evidence: serde_json::Value =
            serde_json::from_slice(&fs::read(&purges[0]).unwrap()).unwrap();
        assert_eq!(
            purge_evidence["provisioningLockPresent"],
            true,
            "the invalid cache must be purged only while the provisioning lock is held"
        );
        assert!(
            !provisioning_lock.exists(),
            "the completed repair must release the provisioning lock"
        );

        let final_path = ensure_engine_managed("pinned")
            .expect("the repaired engine must pass final verification");
        assert_eq!(final_path, cache.bin);
        let record: serde_json::Value =
            serde_json::from_slice(&fs::read(&cache.lock).unwrap()).unwrap();
        assert_eq!(record["version"], yampdf::engine_manager_service::ENGINE_VERSION);
        assert_eq!(record["sha256"], archive_sha);
        assert_eq!(record["binarySha256"], cache.digest_of());
        assert!(
            repaired_marker.exists(),
            "the verified repaired engine must be the binary that is run"
        );
        assert!(
            !cache.marker().exists(),
            "the stale engine must never execute before its digest is compared"
        );
    });

    assert_eq!(
        server.request_count(),
        1,
        "two concurrent callers must perform exactly one archive download"
    );
    assert!(
        !server.stale_marker_observed.load(Ordering::Relaxed),
        "the stale engine marker must not exist when the verified archive is requested"
    );
    assert!(
        !server.download_without_lock.load(Ordering::Relaxed),
        "repair download must begin while the provisioning lock is held"
    );
    server.stop();
    cache.cleanup();
}

#[test]
fn a_failed_replacement_preserves_the_previous_engine_and_activation_record() {
    let _environment = lock_test_environment();
    let cache = ManagedCache::new("failed-replacement", yampdf::engine_manager_service::ENGINE_VERSION);
    cache.write_record(Some(&cache.digest_of()), yampdf::engine_manager_service::ENGINE_SHA256);
    let original_binary = fs::read(&cache.bin).unwrap();
    let original_record = fs::read(&cache.lock).unwrap();
    let archive = verified_engine_archive(&cache.home.join("new-marker"));
    let mut server = ArchiveServer::start(archive, cache.marker(), cache.home.join(".cache/yampdf/engine/.lock"));
    with_home(&cache, || {
        let _url = EnvironmentGuard::set("YAMPDF_ENGINE_URL", &server.url);
        let _digest = EnvironmentGuard::set("YAMPDF_ENGINE_SHA256", "0".repeat(64));
        let error = ensure_engine_managed("pinned").unwrap_err();
        assert_eq!(error.code, "ENGINE_VERSION_MISMATCH");
        assert_eq!(fs::read(&cache.bin).unwrap(), original_binary);
        assert_eq!(fs::read(&cache.lock).unwrap(), original_record);
        assert!(!cache.marker().exists());
        assert!(!cache.home.join("new-marker").exists());
    });
    server.stop();
    assert_eq!(server.request_count(), 1);
    cache.cleanup();
}

#[test]
fn a_legacy_cli_digest_override_does_not_authorize_an_automatic_render() {
    let _environment = lock_test_environment();
    let cache = ManagedCache::new("legacy-cli-digest", yampdf::engine_manager_service::ENGINE_VERSION);
    let foreign_archive = "a".repeat(64);
    cache.write_record(Some(&cache.digest_of()), &foreign_archive);
    with_home(&cache, || {
        let _override = EnvironmentGuard::set("YAMPDF_ENGINE_SHA256", &foreign_archive);
        let _engine = EnvironmentGuard::remove("YAMPDF_ENGINE");
        let _chrome = EnvironmentGuard::remove("YAMPDF_CHROME");
        assert_eq!(ensure_engine_managed("offline").unwrap(), cache.bin);
        assert!(cache.marker().exists(), "an explicit legacy invocation may use its own verified mirror");
        fs::remove_file(cache.marker()).unwrap();
        let error = ensure_engine("pinned").unwrap_err();
        assert_eq!(error.code, "ENGINE_VERSION_MISMATCH");
        assert!(!cache.marker().exists(), "automatic rendering must not execute a foreign pin");
    });
    cache.cleanup();
}

#[test]
fn an_operator_override_stays_an_explicit_approval() {
    let _environment = lock_test_environment();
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

    for variable in ["YAMPDF_ENGINE", "YAMPDF_CHROME"] {
        let _engine = EnvironmentGuard::remove("YAMPDF_ENGINE");
        let _chrome = EnvironmentGuard::remove("YAMPDF_CHROME");
        let _override = EnvironmentGuard::set(variable, &bin);

        let path = ensure_engine("pinned")
            .expect("an explicit operator approval is honoured");
        assert_eq!(path, bin, "{variable} must select the approved binary");
    }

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
    let _environment = lock_test_environment();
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

#[test]
fn a_verifier_deadline_kills_descendants_and_preserves_the_verified_cache() {
    let _environment = lock_test_environment();
    let cache = ManagedCache::new("deadline", yampdf::engine_manager_service::ENGINE_VERSION);
    let descendant_pid = cache.home.join("verifier-descendant.pid");
    let script = format!(
        "#!/bin/sh\n(setsid sh -c 'trap \"\" TERM; sleep 5') &\necho $! > '{}'\nsleep 5\ntouch '{}'\necho 'Chrome Headless Shell {}'\n",
        descendant_pid.display(),
        cache.marker().display(),
        yampdf::engine_manager_service::ENGINE_VERSION,
    );
    fs::write(&cache.bin, script).unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&cache.bin, fs::Permissions::from_mode(0o755)).unwrap();
    }
    cache.write_record(
        Some(&cache.digest_of()),
        yampdf::engine_manager_service::ENGINE_SHA256,
    );
    let binary_before = fs::read(&cache.bin).unwrap();
    let record_before = fs::read(&cache.lock).unwrap();

    with_home(&cache, || {
        let _timeout = EnvironmentGuard::set("YAMPDF_ENGINE_VERIFY_TIMEOUT_MS", "150");
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
        let started = Instant::now();
        let error = ensure_engine_managed("offline")
            .expect_err("a verifier over its own deadline must be refused");
        assert_eq!(error.code, "ENGINE_UNAVAILABLE");
        assert_eq!(error.operation, "engine.verify");
        assert_eq!(error.message, "engine verify exceeded 150 ms");
        assert!(
            started.elapsed() < Duration::from_millis(750),
            "the verifier deadline must not inherit a pipe-holder's lifetime: {:?}",
            started.elapsed(),
        );
    });

    assert_eq!(fs::read(&cache.bin).unwrap(), binary_before);
    assert_eq!(fs::read(&cache.lock).unwrap(), record_before);
    with_home(&cache, || {
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
    });
    assert!(!cache.marker().exists(), "the timed-out verifier must not continue");
    let descendant = fs::read_to_string(&descendant_pid)
        .expect("the verifier must name its descendant")
        .trim()
        .parse::<u32>()
        .expect("the descendant pid must be numeric");
    let descendant_path = PathBuf::from(format!("/proc/{descendant}"));
    let cleanup_deadline = Instant::now() + Duration::from_secs(2);
    while descendant_path.exists() && Instant::now() < cleanup_deadline {
        thread::sleep(Duration::from_millis(10));
    }
    assert!(
        !descendant_path.exists(),
        "the verifier descendant must be terminated (pid {descendant})"
    );
    cache.cleanup();
}

#[test]
fn a_reparented_verifier_descendant_is_claimed_after_root_exit() {
    let _environment = lock_test_environment();
    let cache = ManagedCache::new(
        "reparented-verifier",
        yampdf::engine_manager_service::ENGINE_VERSION,
    );
    let descendant_pid = cache.home.join("verifier-descendant.pid");
    let inherited_owner = cache.home.join("verifier-owner.txt");
    let ready = cache.home.join("verifier-ready");
    // Make the child observable before reparenting it. Without this handshake
    // normal cleanup can kill it before the test's probe files have been written.
    let script = format!(
        r#"#!/bin/sh
(setsid sh -c 'trap "" TERM
    echo "$$" > "$1"
    echo "$YAMPDF_AUX_OWNER" > "$2"
    mkdir "$3"
    sleep 30
' sh '{}' '{}' '{}') &
while [ ! -d '{}' ]; do sleep 0.01; done
echo 'Chrome Headless Shell {}'
exit 0
"#,
        descendant_pid.display(),
        inherited_owner.display(),
        ready.display(),
        ready.display(),
        yampdf::engine_manager_service::ENGINE_VERSION,
    );
    fs::write(&cache.bin, script).unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&cache.bin, fs::Permissions::from_mode(0o755)).unwrap();
    }
    cache.write_record(
        Some(&cache.digest_of()),
        yampdf::engine_manager_service::ENGINE_SHA256,
    );
    let binary_before = fs::read(&cache.bin).unwrap();
    let record_before = fs::read(&cache.lock).unwrap();

    with_home(&cache, || {
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
        let path = ensure_engine_managed("offline")
            .expect("a completed verifier must reclaim a reparented pipe holder");
        assert_eq!(path, cache.bin);
    });

    let owner = fs::read_to_string(&inherited_owner)
        .expect("the detached verifier must observe its ownership marker")
        .trim()
        .to_string();
    assert!(!owner.is_empty(), "the verifier must inherit an owner marker");
    assert_eq!(fs::read(&cache.bin).unwrap(), binary_before);
    assert_eq!(fs::read(&cache.lock).unwrap(), record_before);
    with_home(&cache, || {
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
    });
    let descendant = fs::read_to_string(&descendant_pid)
        .expect("the verifier must name its reparented descendant")
        .trim()
        .parse::<u32>()
        .expect("the descendant pid must be numeric");
    let descendant_path = PathBuf::from(format!("/proc/{descendant}"));
    let cleanup_deadline = Instant::now() + Duration::from_secs(2);
    while descendant_path.exists() && Instant::now() < cleanup_deadline {
        thread::sleep(Duration::from_millis(10));
    }
    assert!(
        !descendant_path.exists(),
        "the reparented verifier descendant must be terminated (pid {descendant})"
    );
    cache.cleanup();
}

#[test]
fn a_digest_deadline_preserves_the_previous_verified_engine_state() {
    let _environment = lock_test_environment();
    let cache = ManagedCache::new("digest-deadline", yampdf::engine_manager_service::ENGINE_VERSION);
    let file = fs::OpenOptions::new().write(true).open(&cache.bin).unwrap();
    file.set_len(64 * 1024 * 1024).unwrap();
    drop(file);
    let binary_digest = cache.digest_of();
    cache.write_record(
        Some(&binary_digest),
        yampdf::engine_manager_service::ENGINE_SHA256,
    );
    let record_before = fs::read(&cache.lock).unwrap();

    with_home(&cache, || {
        let _default_budget = EnvironmentGuard::remove("YAMPDF_ENGINE_DIGEST_TIMEOUT_MS");
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
        {
            let _timeout = EnvironmentGuard::set("YAMPDF_ENGINE_DIGEST_TIMEOUT_MS", "1");
            let started = Instant::now();
            let error = ensure_engine_managed("offline")
                .expect_err("a digest over its own deadline must be refused");
            assert_eq!(error.code, "ENGINE_UNAVAILABLE");
            assert_eq!(error.operation, "engine.digest");
            assert_eq!(error.message, "engine digest exceeded 1 ms");
            assert!(
                started.elapsed() < Duration::from_millis(750),
                "the digest deadline must not read the complete engine: {:?}",
                started.elapsed(),
            );
        }
        assert_eq!(engine_status("pinned").state, EngineState::Verified);
    });

    assert_eq!(cache.digest_of(), binary_digest);
    assert_eq!(fs::read(&cache.lock).unwrap(), record_before);
    assert!(!cache.marker().exists(), "the timed-out digest must not run the verifier");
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
