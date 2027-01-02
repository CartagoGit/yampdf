//! The worker verifies the engine it runs — the public path has no bypass.
//!
//! The worker is the PUBLIC entry point of the library: the TypeScript, the
//! Python and the PHP bindings all reach the engine through it. It used to
//! resolve the engine with `resolve_engine()` — which returns a PATH without
//! comparing any digest — and hand that path to the planner as an OVERRIDE,
//! and the renderer treats an override as an explicit approval. The managed
//! cache therefore reached the renderer UNVERIFIED through the worker, even
//! though the resolver verifies it when it is called directly.
//!
//! The proof runs through the PUBLIC surface (`yampdf::engine_service`), and
//! through the worker itself: the guarantee is about what the library may
//! RUN, not about an internal helper a test alone can reach.
//!
//! cargo test --release --test worker_engine_trust_spec -- --test-threads=1
use std::ffi::OsString;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use yampdf::engine_manager_service::engine_status;
use yampdf::engine_service::{worker_engine, WorkerEngine};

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
}

impl Drop for EnvironmentGuard {
    fn drop(&mut self) {
        match self.previous.take() {
            Some(value) => std::env::set_var(self.name, value),
            None => std::env::remove_var(self.name),
        }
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
    fn new(tag: &str) -> Self {
        let home = std::env::temp_dir().join(format!(
            "yampdf-worker-trust-{tag}-{:x}",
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
                "#!/bin/sh\ntouch '{}'\necho \"Chrome Headless Shell {}\"\n",
                marker.display(),
                yampdf::engine_manager_service::ENGINE_VERSION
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
    fn write_record(&self, binary_sha: Option<&str>) {
        let mut record = serde_json::json!({
            "version": yampdf::engine_manager_service::ENGINE_VERSION,
            "sha256": yampdf::engine_manager_service::ENGINE_SHA256,
        });
        if let Some(digest) = binary_sha {
            record["binarySha256"] = serde_json::json!(digest);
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

/// The engine the worker would use, and whether it may run.
fn worker_decision() -> Result<bool, String> {
    match worker_engine() {
        WorkerEngine::Ready(engine) => Ok(engine.path() == engine.path()),
        WorkerEngine::Missing => Err("no engine is installed".to_string()),
        WorkerEngine::Unproven(e) => Err(format!("{}: {}", e.code, e.message)),
    }
}

#[test]
fn the_worker_bounds_verifier_output_and_kills_descendants() {
    for (stream, redirection) in [("stdout", ""), ("stderr", " >&2")] {
        let cache = ManagedCache::new(&format!("bounded-{stream}"));
        let descendant_pid = cache.home.join("verifier-descendant.pid");
        fs::write(
            &cache.bin,
            format!(
                "#!/bin/sh\n(setsid sh -c 'trap \"\" TERM; sleep 5') &\necho $! > '{}'\nhead -c 65537 /dev/zero{}\nsleep 5\n",
                descendant_pid.display(),
                redirection,
            ),
        )
        .unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&cache.bin, fs::Permissions::from_mode(0o755)).unwrap();
        }
        cache.write_record(Some(&cache.digest_of()));
        let binary_before = fs::read(&cache.bin).unwrap();
        let record_before = fs::read(&cache.lock).unwrap();

        with_home(&cache, || {
            assert_eq!(engine_status("pinned").state.as_str(), "verified");
            let started = Instant::now();
            let error = match worker_engine() {
                WorkerEngine::Unproven(error) => error,
                other => panic!("bounded verifier {stream} must be refused: {other:?}"),
            };
            assert_eq!(error.code, "ENGINE_UNAVAILABLE");
            assert_eq!(error.operation, "render");
            assert_eq!(
                error.message,
                format!("engine not verified: engine verify {stream} exceeded 65536 bytes")
            );
            assert!(
                started.elapsed() < Duration::from_millis(1_000),
                "{stream} overflow must terminate promptly: {:?}",
                started.elapsed(),
            );
        });

        assert_eq!(fs::read(&cache.bin).unwrap(), binary_before);
        assert_eq!(fs::read(&cache.lock).unwrap(), record_before);
        with_home(&cache, || {
            assert_eq!(engine_status("pinned").state.as_str(), "verified");
        });
        let descendant = fs::read_to_string(&descendant_pid)
            .expect("the verifier must name its descendant")
            .trim()
            .parse::<u32>()
            .expect("the descendant pid must be numeric");
        let descendant_path = PathBuf::from(format!("/proc/{descendant}"));
        let cleanup_deadline = Instant::now() + Duration::from_secs(2);
        while descendant_path.exists() && Instant::now() < cleanup_deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert!(
            !descendant_path.exists(),
            "the verifier {stream} descendant must be terminated (pid {descendant})"
        );
        cache.cleanup();
    }
}

#[test]
fn the_worker_deadline_kills_escaped_descendants_and_preserves_verified_state() {
    let cache = ManagedCache::new("escaped-deadline");
    let descendant_pid = cache.home.join("verifier-descendant.pid");
    fs::write(
        &cache.bin,
        format!(
            "#!/bin/sh\n(setsid sh -c 'trap \"\" TERM; sleep 5') &\necho $! > '{}'\nsleep 5\ntouch '{}'\necho 'Chrome Headless Shell {}'\n",
            descendant_pid.display(),
            cache.marker().display(),
            yampdf::engine_manager_service::ENGINE_VERSION,
        ),
    )
    .unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&cache.bin, fs::Permissions::from_mode(0o755)).unwrap();
    }
    cache.write_record(Some(&cache.digest_of()));
    let binary_before = fs::read(&cache.bin).unwrap();
    let record_before = fs::read(&cache.lock).unwrap();

    with_home(&cache, || {
        let _timeout = EnvironmentGuard::set("YAMPDF_ENGINE_VERIFY_TIMEOUT_MS", "150");
        assert_eq!(engine_status("pinned").state.as_str(), "verified");
        let started = Instant::now();
        let error = match worker_engine() {
            WorkerEngine::Unproven(error) => error,
            other => panic!("an over-deadline verifier must be refused: {other:?}"),
        };
        assert_eq!(error.code, "ENGINE_UNAVAILABLE");
        assert_eq!(error.operation, "render");
        assert_eq!(error.message, "engine not verified: engine verify exceeded 150 ms");
        assert!(
            started.elapsed() < Duration::from_millis(750),
            "the worker verifier must not wait for an escaped pipe holder: {:?}",
            started.elapsed(),
        );
    });

    assert_eq!(fs::read(&cache.bin).unwrap(), binary_before);
    assert_eq!(fs::read(&cache.lock).unwrap(), record_before);
    with_home(&cache, || {
        assert_eq!(engine_status("pinned").state.as_str(), "verified");
    });
    assert!(!cache.marker().exists(), "the timed-out verifier must not continue");
    let descendant = fs::read_to_string(&descendant_pid)
        .expect("the verifier must name its escaped descendant")
        .trim()
        .parse::<u32>()
        .expect("the descendant pid must be numeric");
    let descendant_path = PathBuf::from(format!("/proc/{descendant}"));
    let cleanup_deadline = Instant::now() + Duration::from_secs(2);
    while descendant_path.exists() && Instant::now() < cleanup_deadline {
        std::thread::sleep(Duration::from_millis(10));
    }
    assert!(
        !descendant_path.exists(),
        "the escaped verifier descendant must be terminated (pid {descendant})"
    );
    cache.cleanup();
}

#[test]
fn the_worker_claims_a_reparented_verifier_descendant_after_root_exit() {
    let cache = ManagedCache::new("reparented-verifier");
    let descendant_pid = cache.home.join("verifier-descendant.pid");
    let inherited_owner = cache.home.join("verifier-owner.txt");
    fs::write(
        &cache.bin,
        format!(
            "#!/bin/sh\n(setsid sh -c 'trap \"\" TERM; echo $$ > \"{}\"; echo \"$YAMPDF_AUX_OWNER\" > \"{}\"; sleep 30') &\necho 'Chrome Headless Shell {}'\nexit 0\n",
            descendant_pid.display(),
            inherited_owner.display(),
            yampdf::engine_manager_service::ENGINE_VERSION,
        ),
    )
    .unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&cache.bin, fs::Permissions::from_mode(0o755)).unwrap();
    }
    cache.write_record(Some(&cache.digest_of()));
    let binary_before = fs::read(&cache.bin).unwrap();
    let record_before = fs::read(&cache.lock).unwrap();

    with_home(&cache, || {
        assert_eq!(engine_status("pinned").state.as_str(), "verified");
        match worker_engine() {
            WorkerEngine::Ready(engine) => assert_eq!(engine.path(), cache.bin),
            other => panic!("a completed verifier must yield a ready worker engine: {other:?}"),
        }
    });

    let owner = fs::read_to_string(&inherited_owner)
        .expect("the detached verifier must observe its ownership marker")
        .trim()
        .to_string();
    assert!(!owner.is_empty(), "the verifier must inherit an owner marker");
    assert_eq!(fs::read(&cache.bin).unwrap(), binary_before);
    assert_eq!(fs::read(&cache.lock).unwrap(), record_before);
    with_home(&cache, || {
        assert_eq!(engine_status("pinned").state.as_str(), "verified");
    });
    let descendant = fs::read_to_string(&descendant_pid)
        .expect("the worker verifier must name its reparented descendant")
        .trim()
        .parse::<u32>()
        .expect("the descendant pid must be numeric");
    let descendant_path = PathBuf::from(format!("/proc/{descendant}"));
    let cleanup_deadline = Instant::now() + Duration::from_secs(2);
    while descendant_path.exists() && Instant::now() < cleanup_deadline {
        std::thread::sleep(Duration::from_millis(10));
    }
    assert!(
        !descendant_path.exists(),
        "the worker verifier descendant must be terminated (pid {descendant})"
    );
    cache.cleanup();
}

#[test]
fn the_worker_refuses_a_tampered_managed_engine_and_never_runs_it() {
    // Every scenario of the worker's trust boundary, in one test: the
    // variable that selects the managed cache is process-wide.
    //
    // 1. A tampered engine is refused BEFORE it is executed.
    // 2. An activation record with no recorded digest is refused as
    //    unproven.
    // 3. A verified engine is accepted and may run.
    // 4. An engine with no activation record at all is refused.
    let tampered = ManagedCache::new("tampered");
    let unproven = ManagedCache::new("unproven");
    let verified = ManagedCache::new("verified");
    let no_record = ManagedCache::new("no-record");

    with_home(&tampered, || {
        tampered.write_record(Some(&"0".repeat(64)));
        let e = worker_decision().expect_err("a tampered engine must be refused");
        assert!(
            e.starts_with("SECURITY_POLICY"),
            "the refusal must carry the stable code: {e}"
        );
        assert!(
            !tampered.marker().exists(),
            "the tampered engine must not be executed before its digest is compared"
        );
    });

    with_home(&unproven, || {
        unproven.write_record(None);
        let e = worker_decision().expect_err("an unproven engine must be refused");
        assert!(
            e.starts_with("SECURITY_POLICY"),
            "the refusal must carry the stable code: {e}"
        );
        assert!(!unproven.marker().exists(), "an unproven engine must not be executed");
    });

    with_home(&verified, || {
        let digest = verified.digest_of();
        verified.write_record(Some(&digest));
        assert!(
            worker_decision().is_ok(),
            "a verified engine must be accepted by the worker"
        );
    });

    with_home(&no_record, || {
        let e = worker_decision().expect_err("an engine with no record must be refused");
        assert!(
            e.starts_with("ENGINE_UNAVAILABLE"),
            "the refusal must carry the stable code: {e}"
        );
        assert!(!no_record.marker().exists(), "an engine with no record must not run");
    });

    for cache in [&tampered, &unproven, &verified, &no_record] {
        cache.cleanup();
    }
}

#[test]
fn the_worker_runs_the_engine_the_activation_record_attests() {
    // The engine the worker hands to the renderer is the one the record
    // attests: the path is the managed cache's binary, not some other.
    let verified = ManagedCache::new("attested");
    with_home(&verified, || {
        let digest = verified.digest_of();
        verified.write_record(Some(&digest));
        match worker_engine() {
            WorkerEngine::Ready(engine) => {
                assert_eq!(
                    engine.path(),
                    verified.bin,
                    "the worker must run the engine the record attests"
                );
                assert_eq!(
                    engine.source(),
                    yampdf::engine_service::EngineSource::VerifiedCache,
                    "the managed cache is the verified path"
                );
            }
            other => panic!("a verified engine must be ready: {other:?}"),
        }
    });
    verified.cleanup();
}

#[test]
fn an_operator_override_stays_an_explicit_approval_through_the_worker() {
    // The operator named this binary: an explicit approval, not a managed
    // cache. The worker uses it as it is — and says so.
    let dir = std::env::temp_dir().join(format!(
        "yampdf-worker-override-{:x}",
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

    let _explicit_override = EnvironmentGuard::set("YAMPDF_ENGINE", &bin);
    match worker_engine() {
        WorkerEngine::Ready(engine) => {
            assert_eq!(engine.path(), bin, "the override must be the engine that runs");
            assert_eq!(
                engine.source(),
                yampdf::engine_service::EngineSource::OperatorOverride,
                "an operator override is an explicit approval, not a verified cache"
            );
        }
        other => panic!("an explicit override must be ready: {other:?}"),
    }

    let missing = dir.join("missing-chromium");
    let _missing_override = EnvironmentGuard::set("YAMPDF_ENGINE", &missing);
    let error = yampdf::engine_service::ensure_engine("offline").expect_err("missing explicit override");
    assert_eq!(error.code, "ENGINE_UNAVAILABLE");
    assert_eq!(error.operation, "render");
    assert_eq!(error.message, format!("YAMPDF_ENGINE points at a path that does not exist: {}", missing.display()));
    let _ = fs::remove_dir_all(&dir);
}

/// An engine that cannot be proven must not block the operations that do
/// not need Chromium.
///
/// The worker used to resolve the engine at STARTUP and refuse every job
/// when it could not be proven — including a save, a merge or an
/// inspection, none of which runs a browser. The engine is now resolved by
/// the job that needs it.
#[test]
fn an_unproven_engine_does_not_block_the_operations_that_do_not_need_it() {
    // A managed cache whose engine cannot be proven: the digest does not
    // match the record.
    let cache = ManagedCache::new("unproven-blocks-nothing");
    cache.write_record(Some(&"0".repeat(64)));

    with_home(&cache, || {
        // A SAVE needs no engine: it must succeed.
        let target = cache.home.join("out.pdf");
        let job = serde_json::json!({
            "operation": "save",
            "path": target.to_str().unwrap(),
            "bytesBase64": "JVBERi0xLjc=",
        })
        .to_string();
        let frame = yampdf::worker_service::handle(&job, None);
        let header = header_of(&frame);
        assert_eq!(
            header["ok"],
            serde_json::json!(true),
            "a save must not need the engine: {header}"
        );
        assert!(target.exists(), "the save must have written the file");

        // A RENDER does need the engine: it must be refused with the
        // stable diagnostic, and the binary must not run.
        let job = serde_json::json!({
            "contractVersion": 0,
            "operation": "render",
            "html": "<p>x</p>",
            "size": "A5",
        })
        .to_string();
        let frame = yampdf::worker_service::handle(&job, None);
        let header = header_of(&frame);
        assert_eq!(header["ok"], serde_json::json!(false), "a render must be refused");
        assert_eq!(
            header["code"],
            serde_json::json!("SECURITY_POLICY"),
            "the refusal must carry the stable code: {header}"
        );
        let diagnostic = header["message"].as_str().unwrap();
        assert!(diagnostic.starts_with("engine not verified:"), "{diagnostic}");
        assert!(
            !cache.marker().exists(),
            "the unproven engine must not be executed"
        );
    });
    cache.cleanup();
}

#[test]
fn an_installed_worker_explains_missing_chromium_and_still_processes_pdfs() {
    let cache = ManagedCache::new("missing-engine");
    fs::remove_file(&cache.bin).unwrap();
    let fixture = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/signatures/certification.pdf");
    let source = PathBuf::from(env!("CARGO_BIN_EXE_yampdf-worker"));
    // Keep the search inside scratch even when TMPDIR is inside a checkout.
    let home = (0..8).fold(cache.home.clone(), |path, _| path.join("isolated"));
    fs::create_dir_all(home.join("core")).unwrap();
    let worker = home.join(source.file_name().unwrap());
    fs::copy(source, &worker).unwrap();

    let render_job = |policy| serde_json::json!({
        "contractVersion": 0, "operation": "render", "html": "<p>Example</p>", "enginePolicy": policy,
    });
    let pinned = render_job("pinned");
    let offline = render_job("offline");
    let jobs = [
        pinned.clone(),
        offline.clone(),
        render_job("managed"),
        serde_json::json!({"contractVersion": 0, "operation": "render", "html": "<p>omitted</p>"}),
        serde_json::json!({"contractVersion": 0, "operation": "renderBatch", "documents": [pinned, offline]}),
        serde_json::json!({"contractVersion": 0, "operation": "inspect", "inputs": [fixture]}),
        serde_json::json!({"contractVersion": 0, "operation": "merge", "inputs": [fixture, fixture]}),
    ];
    let mut child = Command::new(worker)
        .current_dir(&home)
        .env("YAMPDF_HOME", &home)
        .env("YAMPDF_OFFLINE", "1")
        .env_remove("YAMPDF_ENGINE")
        .env_remove("YAMPDF_CHROME")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .expect("start the installed worker");
    {
        let mut input = child.stdin.take().unwrap();
        for job in jobs {
            writeln!(input, "{job}").unwrap();
        }
    }
    let output = child.wait_with_output().unwrap();
    cache.cleanup();

    assert!(output.status.success());
    let mut frames = output.stdout.as_slice();
    let mut missing_engine_message = None;
    for operation in ["render", "render", "render", "render", "renderBatch"] {
        let (header, payload) = next_frame(&mut frames);
        assert!(payload.is_empty());
        assert_eq!(header["ok"], false, "{header}");
        assert_eq!(header["code"], "ENGINE_UNAVAILABLE", "{header}");
        assert_eq!(header["operation"], operation, "{header}");
        let diagnostic = header["message"].as_str().unwrap();
        assert!(diagnostic.starts_with("No Chromium engine is configured."), "{diagnostic}");
        assert!(diagnostic.contains("Set YAMPDF_ENGINE to the absolute path"), "{diagnostic}");
        assert!(diagnostic.contains("docs/engine-management.md"), "{diagnostic}");
        assert!(!diagnostic.contains("policy="), "{diagnostic}");
        assert!(!diagnostic.contains("tools/scripts/"), "{diagnostic}");
        let expected = missing_engine_message.get_or_insert_with(|| diagnostic.to_owned());
        assert_eq!(expected.as_str(), diagnostic);
    }

    let (header, inspection) = next_frame(&mut frames);
    assert_eq!(header["ok"], true, "{header}");
    assert_eq!(header["kind"], "json", "{header}");
    let report: serde_json::Value = serde_json::from_slice(inspection).unwrap();
    assert_eq!(report["pages"], 1);

    let (header, merged) = next_frame(&mut frames);
    assert_eq!(header["ok"], true, "{header}");
    assert_eq!(header["kind"], "pdf", "{header}");
    assert!(merged.starts_with(b"%PDF-"));
    assert!(frames.is_empty());
}

#[test]
fn managed_admission_validates_jobs_before_engine_selection() {
    let cache = ManagedCache::new("managed-invalid");
    let path = cache.home.join("missing-chromium");
    let _home = EnvironmentGuard::set("YAMPDF_HOME", &cache.home);
    let _override = EnvironmentGuard::set("YAMPDF_ENGINE", &path);
    let malformed = [
        serde_json::json!({"contractVersion": 0, "operation": "render", "enginePolicy": "managed", "html": 42}),
        serde_json::json!({"contractVersion": 0, "operation": "renderBatch", "enginePolicy": "managed", "documents": [{"html":"a"}, {"html":"b", "size":"A5", "margin":"100mm"}]}),
    ];
    for input in malformed {
        let header = header_of(&yampdf::worker_service::handle(&input.to_string(), None));
        assert_eq!(header["code"], "INVALID_INPUT", "{header}");
    }
    let repeat = |output: &PathBuf, overwrite| serde_json::json!({
        "contractVersion": 0, "operation": "repeat", "enginePolicy": "managed", "html":"<p>a</p>",
        "repeat": {"count": 1, "allowLargeOutput": true}, "outputPath": output, "overwrite": overwrite,
    });
    let missing_parent = cache.home.join("missing-parent/output.pdf");
    let header = header_of(&yampdf::worker_service::handle(&repeat(&missing_parent, false).to_string(), None));
    assert_eq!(header["code"], "RESOURCE_MISSING", "{header}");
    let header = header_of(&yampdf::worker_service::handle(&repeat(&cache.home, true).to_string(), None));
    assert_eq!(header["code"], "IO_ERROR", "{header}");
    assert!(header["message"].as_str().unwrap().contains("directory"));
    let valid = serde_json::json!({"contractVersion": 0, "operation": "render", "enginePolicy": "managed", "html":"<p>a</p>"});
    let header = header_of(&yampdf::worker_service::handle(&valid.to_string(), None));
    assert_eq!(header["code"], "ENGINE_UNAVAILABLE", "{header}");
    assert!(header["message"].as_str().unwrap().contains("YAMPDF_ENGINE"));
    assert!(!cache.marker().exists(), "an invalid explicit override must not fall through");
    cache.cleanup();
}

fn next_frame<'a>(frames: &mut &'a [u8]) -> (serde_json::Value, &'a [u8]) {
    let header = header_of(frames);
    let header_length = u32::from_be_bytes(frames[..4].try_into().unwrap()) as usize;
    let payload_length = header["payloadLength"].as_u64().unwrap_or(0) as usize;
    let (payload, remaining) = frames[4 + header_length..].split_at(payload_length);
    *frames = remaining;
    (header, payload)
}

/// The frame the worker answers with, decoded back into its header.
fn header_of(frame: &[u8]) -> serde_json::Value {
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let json = std::str::from_utf8(&frame[4..4 + len]).expect("the header must be UTF-8");
    serde_json::from_str(json).expect("the header must be JSON")
}
