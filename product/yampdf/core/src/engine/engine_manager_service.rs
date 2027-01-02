//! Engine manager — verified fixed-version provisioning:
//! explicit policies (pinned/offline), SHA-256-verified download to temporary,
//! size cap, kernel-backed inter-process locking, traversal- and
//! symlink-safe extraction, atomic activation + engine.prev recovery, honest
//! stable error codes. NEVER fakes "latest", NEVER downloads under offline.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
#[cfg(not(windows))]
use std::process::{Child as BrowserChild, Stdio};
#[cfg(any(not(windows), test))]
use std::process::Command;
#[cfg(windows)]
use crate::io::windows_browser_service::BrowserChild;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};


use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::io::process_guard::{capture_pipe, create_private_file, TempDir};
use crate::io::user_cache_service::{cache_ancestors_are_safe, ensure_private_directory, open_owned_regular_file, offline_requested, preflight_zip_directory, read_bounded_record, user_cache_base, valid_member_path};
#[cfg(test)]
use crate::io::process_guard::CapturedPipe;
use crate::engine::engine_service::package_home;
use crate::engine::engine_toolchain::{archive_relative_path, host_target, manifest, Target};
pub use crate::engine::engine_toolchain::{ENGINE_ARCHIVE_ROOT, ENGINE_EXECUTABLE, ENGINE_MAX_BYTES, ENGINE_SHA256, ENGINE_TARGET_SUPPORTED, ENGINE_URL, ENGINE_REVOKED, ENGINE_VERSION};
use crate::contract::errors_constant::{
    YamPdfError, CANCELLED, ENGINE_UNAVAILABLE, ENGINE_VERSION_MISMATCH, IO_ERROR, SECURITY_POLICY,
};

#[path = "provision_lock_service.rs"]
mod provision_lock_service;

/// Shared kernel lock primitive used by the independent Sass cache namespace.
pub(crate) fn acquire_provision_lock(root: &Path) -> std::io::Result<provision_lock_service::ProvisionLock> {
    provision_lock_service::acquire(root, Duration::from_secs(120))
}

/// The pinned, verified engine metadata is read from the core toolchain manifest.
fn engine_version() -> &'static str { ENGINE_VERSION }
fn require_host_target() -> Result<&'static Target, YamPdfError> {
    if !ENGINE_TARGET_SUPPORTED {
        return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "no verified managed browser pin exists for this OS/ABI; set YAMPDF_ENGINE or YAMPDF_CHROME explicitly"));
    }
    host_target().ok_or_else(|| YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "the checked-in browser pin is missing for this target"))
}
const ENGINE_VERIFY_TIMEOUT_MS: u64 = 30_000;
const ENGINE_DIGEST_TIMEOUT_MS: u64 = 30_000;
const ENGINE_DOWNLOAD_TIMEOUT_MS: u64 = 120_000;
const ENGINE_CONNECT_TIMEOUT_MS: u64 = 30_000;
const ENGINE_AUX_OUTPUT_BYTES: usize = 64 * 1024;
const ENGINE_PROVISION_TIMEOUT: Duration = Duration::from_secs(420);

#[derive(Clone, Copy)]
struct ProvisionContext<'a> {
    deadline: Instant,
    cancel: Option<&'a AtomicBool>,
}

impl ProvisionContext<'_> {
    fn default_budget() -> Self {
        Self { deadline: Instant::now() + ENGINE_PROVISION_TIMEOUT, cancel: None }
    }

    fn checkpoint(&self) -> Result<(), YamPdfError> {
        if self.cancel.is_some_and(|flag| flag.load(Ordering::Acquire)) {
            return Err(YamPdfError::new(CANCELLED, "engine", "engine provisioning cancelled"));
        }
        if Instant::now() >= self.deadline {
            return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "engine provisioning deadline elapsed"));
        }
        Ok(())
    }

    fn phase_deadline(&self, ms: u64) -> Instant {
        self.deadline.min(Instant::now() + Duration::from_millis(ms))
    }

    fn phase_timeout_ms(&self, ms: u64) -> Result<u64, YamPdfError> {
        self.checkpoint()?;
        let remaining = self.deadline.saturating_duration_since(Instant::now()).as_millis();
        Ok((remaining.min(ms as u128) as u64).max(1))
    }
}


/// Test-only refusal selector. It may mark the current pin as revoked, and
/// only that refusal can be added. It never overrides `ENGINE_REVOKED` or
/// approves a pin that the project has revoked.
fn pin_is_revoked(version: &str) -> bool {
    manifest().revoked.iter().any(|revoked| revoked == version)
        || (version == engine_version()
            && std::env::var("YAMPDF_TEST_REVOKE_ENGINE_PIN")
                .ok()
                .as_deref()
                == Some(engine_version()))
}

/// What is KNOWN about the installed engine.
///
/// The status is a READING, never an execution: a status call must not run
/// a binary it cannot vouch for. The state names exactly what is known, so
/// a consumer can tell "nothing is installed" from "something is installed
/// but nothing proves it is what it claims to be" from "it was proven when
/// it was activated, and this call did not re-prove it".
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EngineState {
    /// No binary is installed.
    Missing,
    /// The binary is installed but there is no activation record, or the
    /// record carries no digest: nothing proves what it is.
    Unverified,
    /// The activation record attests a verification that happened AT
    /// ACTIVATION, and the status COMPARED the bytes on disk with the
    /// digest it recorded: they are the bytes that were verified.
    Verified,
    /// The activation record names a version the project has revoked.
    Revoked,
    /// The binary's digest does not match the one recorded at activation:
    /// the bytes on disk are not the bytes that were verified.
    Corrupted,
}

impl EngineState {
    pub fn as_str(&self) -> &'static str {
        match self {
            EngineState::Missing => "missing",
            EngineState::Unverified => "unverified",
            EngineState::Verified => "verified",
            EngineState::Revoked => "revoked",
            EngineState::Corrupted => "corrupted",
        }
    }
}

#[derive(Debug, Clone)]
pub struct EngineStatus {
    pub available: bool,
    pub path: Option<PathBuf>,
    pub version: Option<String>,
    pub policy: String,
    /// What is KNOWN about the installed bytes (never an execution).
    pub state: EngineState,
}

impl EngineStatus {
    pub fn to_json(&self) -> Value {
        json!({
            "available": self.available,
            "path": self.path.as_ref().map(|p| p.to_string_lossy().to_string()),
            "version": self.version,
            "policy": self.policy,
            "state": self.state.as_str(),
        })
    }
}

#[derive(Debug)]
struct EnginePaths {
    root: PathBuf,
    bin: PathBuf,
    record: PathBuf,
    legacy: bool,
}

/// Whether the recognized source or explicitly configured package home uses
/// its established legacy engine directory instead of the installed user cache.
pub(crate) fn engine_cache_uses_legacy_home(home: &Path) -> bool {
    let recognized = home.join("core").is_dir() || home.join("product/yampdf/core").is_dir();
    let explicit = std::env::var_os("YAMPDF_HOME").is_some_and(|path| Path::new(&path) == home);
    let source_checkout = is_source_checkout(home);
    (recognized && explicit) || source_checkout
}

fn is_source_checkout(home: &Path) -> bool {
    home.join(".git").exists() && home.join("product/yampdf/core/Cargo.toml").is_file()
}

fn engine_paths() -> Result<EnginePaths, YamPdfError> {
    let pin = require_host_target()?;
    let home = package_home();
    let requested_legacy = engine_cache_uses_legacy_home(&home);
    // A normal Windows source checkout is commonly under a CI/workspace
    // directory whose inherited ACL grants unrelated users replacement
    // rights. Keep the historical source path when its existing ancestors
    // are safe, otherwise select the private per-user cache. Explicit package
    // homes remain fail-closed in ensure_private_directory and never fall
    // back silently.
    let legacy = requested_legacy && (!cfg!(windows)
        || !is_source_checkout(&home)
        || cache_ancestors_are_safe(&home.join(".cache/yampdf/engine")));
    let root = if legacy {
        home.join(".cache/yampdf/engine")
    } else {
        let key = manifest().targets.iter().find_map(|(key, target)| std::ptr::eq(target, pin).then_some(key))
            .expect("host pin belongs to the checked-in manifest");
        user_cache_base().ok_or_else(|| YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "cannot locate an absolute per-user engine cache directory"))?
            .join("engine").join(engine_version()).join(key)
    };
    let bin = root.join(archive_relative_path(pin));
    let record = root.join("engine.lock.json");
    Ok(EnginePaths { root, bin, record, legacy })
}

/// Discover the versioned or legacy pinned candidate without creating a cache.
pub(crate) fn pinned_engine_candidate() -> Result<PathBuf, YamPdfError> {
    Ok(engine_paths()?.bin)
}

pub(crate) fn provisioning_deadline() -> Instant {
    Instant::now() + ENGINE_PROVISION_TIMEOUT
}

static TEST_LIFECYCLE_SEQUENCE: AtomicU64 = AtomicU64::new(0);
static AUXILIARY_OWNER_SEQUENCE: AtomicU64 = AtomicU64::new(0);

/// Private integration-test observer. It can delay an already-refused cache
/// and record lifecycle evidence, but it cannot select bytes, approve a pin,
/// skip a digest comparison, or change a trust decision.
fn record_test_lifecycle(event: &str, engine_root: &Path) -> Result<Option<PathBuf>, YamPdfError> {
    let Some(root) = std::env::var_os("YAMPDF_TEST_ENGINE_LIFECYCLE_DIR") else {
        return Ok(None);
    };
    let root = PathBuf::from(root);
    fs::create_dir_all(&root).map_err(|e| {
        YamPdfError::new(IO_ERROR, "engine", format!("test lifecycle dir: {e}"))
    })?;
    let sequence = TEST_LIFECYCLE_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    let marker = root.join(format!("{event}-{sequence:04}.json"));
    let evidence = json!({
        "event": event,
        "provisioningLockPresent": provision_lock_service::legacy_marker(engine_root).exists(),
    });
    fs::write(&marker, serde_json::to_vec(&evidence).unwrap()).map_err(|e| {
        YamPdfError::new(IO_ERROR, "engine", format!("test lifecycle marker: {e}"))
    })?;
    Ok(Some(root))
}

/// Hold two concurrent callers after both observe the same invalid cache, so
/// the test deterministically exercises the lock before either can repair it.
fn wait_at_test_invalid_cache_barrier(engine_root: &Path) -> Result<(), YamPdfError> {
    let Some(root) = record_test_lifecycle("invalid-cache", engine_root)? else {
        return Ok(());
    };
    let release = root.join("release-invalid-cache");
    let deadline = Instant::now() + Duration::from_secs(10);
    while !release.exists() {
        if Instant::now() > deadline {
            return Err(YamPdfError::new(
                IO_ERROR,
                "engine",
                "test invalid-cache barrier timed out",
            ));
        }
        std::thread::sleep(Duration::from_millis(5));
    }
    Ok(())
}

/// Read the recorded, verified activation (engine.lock.json).
///
/// The status NEVER EXECUTES the binary it describes. It used to run
/// `--version` when the record carried no version, which meant a status
/// call on an unproven path started the very binary nothing had verified.
/// The version comes from the RECORD; the state comes from comparing the
/// record with the bytes on disk.
pub fn engine_status(policy: &str) -> EngineStatus {
    let policy = if offline_requested(policy == "offline", std::env::var("YAMPDF_OFFLINE").ok().as_deref()) { "offline" } else { policy };
    let paths = engine_paths().ok();
    let Some(paths) = paths.filter(|paths| paths.bin.exists()) else {
        return EngineStatus {
            available: false,
            path: None,
            version: None,
            policy: policy.to_string(),
            state: EngineState::Missing,
        };
    };
    let lock = read_lockfile(&paths.record);
    let bin = paths.bin;
    let expected_archive = if paths.legacy { expected_digest() } else { ENGINE_SHA256.to_string() };
    let version = lock
        .as_ref()
        .and_then(|v| v.get("version"))
        .and_then(|x| x.as_str())
        .map(String::from);
    let state = match &lock {
        None => EngineState::Unverified,
        Some(v) => {
            let recorded_version = v.get("version").and_then(|x| x.as_str()).unwrap_or("");
            let recorded_archive = v.get("sha256").and_then(|x| x.as_str()).unwrap_or("");
            if pin_is_revoked(recorded_version) {
                EngineState::Revoked
            } else if recorded_version != engine_version() || recorded_archive != expected_archive {
                EngineState::Corrupted
            } else {
                // The record carries the digest of the binary that was
                // verified AT ACTIVATION. The status COMPARES the bytes on
                // disk with it: reading and hashing a file does not execute
                // it, and a status that cannot tell a corrupted engine from a
                // good one overstates what it knows.
                //
                // The bytes that match the recorded digest ARE the bytes
                // that were verified, so the state is `verified`. The bytes
                // that do not match are not, and the state is `corrupted`:
                // an installation that was verified at activation and whose
                // content changed since must never be reported as verified.
                match v.get("binarySha256").and_then(|x| x.as_str()) {
                    Some(recorded_binary) => match file_digest(&bin) {
                        Ok(current) if current == recorded_binary => EngineState::Verified,
                        Ok(_) => EngineState::Corrupted,
                        // The bytes could not be read: nothing is proven.
                        Err(_) => EngineState::Unverified,
                    },
                    // A record with no recorded digest proves nothing about
                    // these bytes.
                    None => EngineState::Unverified,
                }
            }
        }
    };
    EngineStatus {
        available: true,
        path: Some(bin),
        version,
        policy: policy.to_string(),
        state,
    }
}

// The pinned archives contain a few dozen entries. Bound expansion well
// above the current native trees, including their executable dependencies.
const ENGINE_MAX_ARCHIVE_ENTRIES: usize = 4096;
const ENGINE_MAX_CENTRAL_DIRECTORY_SPAN: u64 = 8 * 1024 * 1024;
const ENGINE_MAX_EXPANDED_BYTES: u64 = 2 * 1024 * 1024 * 1024;

fn archive_error(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(SECURITY_POLICY, "engine", message)
}

/// Stream only regular files in a private extraction tree. The ZIP reader
/// verifies header consistency (including duplicate central names) before
/// any entry is written. Independently validate portable paths and the
/// actual expanded byte count, not just central-directory declarations.
fn safe_unzip_bounded(zip_path: &Path, dest: &Path, max_entries: usize, max_expanded: u64, deadline: Instant, cancel: Option<&AtomicBool>) -> Result<(), YamPdfError> {
    let checkpoint = || {
        if cancel.is_some_and(|flag| flag.load(Ordering::Acquire)) { return Err(YamPdfError::new(CANCELLED, "engine", "engine extraction cancelled")); }
        if Instant::now() >= deadline {
            return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "engine extraction exceeded its deadline"));
        }
        Ok(())
    };
    checkpoint()?;
    let mut file = fs::File::open(zip_path).map_err(|e| archive_error(format!("zip open: {e}")))?;
    if file.metadata().map_err(|e| archive_error(format!("zip metadata: {e}")))?.len() > ENGINE_MAX_BYTES {
        return Err(archive_error("engine archive exceeds its byte limit"));
    }
    preflight_zip_directory(&mut file, max_entries, ENGINE_MAX_CENTRAL_DIRECTORY_SPAN,
        || checkpoint().map_err(|error| std::io::Error::other(error.message)))
        .map_err(|error| checkpoint().err().unwrap_or_else(|| archive_error(error.to_string())))?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| archive_error(format!("zip read: {e}")))?;
    if archive.len() > max_entries { return Err(archive_error("engine archive has too many entries")); }
    archive.validate_header_consistency().map_err(|e| archive_error(format!("inconsistent engine ZIP headers: {e}")))?;
    checkpoint()?;
    ensure_private_directory(dest).map_err(|e| archive_error(format!("unsafe engine extraction directory: {e}")))?;
    let mut expanded = 0u64;
    let mut entries = HashSet::new();
    let mut path_components = HashMap::<String, String>::new();
    let mut buffer = [0u8; 65536];
    for i in 0..archive.len() {
        checkpoint()?;
        let mut entry = archive.by_index(i).map_err(|e| archive_error(format!("zip entry: {e}")))?;
        let name = entry.name().map_err(|e| archive_error(format!("zip entry name: {e}")))?.to_string();
        let name = if entry.is_dir() { name.strip_suffix('/').unwrap_or(&name) } else { &name };
        if !valid_member_path(name) { return Err(archive_error("engine ZIP contains an unsafe path")); }
        if !entries.insert(name.to_lowercase()) { return Err(archive_error("engine ZIP contains duplicate paths")); }
        // ZIPs from all platforms are admitted under the same case-insensitive
        // collision rule, including implicit parent directories.
        for (end, _) in name.match_indices('/').chain(std::iter::once((name.len(), ""))) {
            let prefix = &name[..end];
            let previous = path_components.entry(prefix.to_lowercase()).or_insert_with(|| prefix.to_string());
            if previous.as_str() != prefix { return Err(archive_error("engine ZIP contains case-colliding paths")); }
        }
        let mode = entry.unix_mode().unwrap_or(0);
        let file_type = mode & 0o170000;
        let out = dest.join(name);
        if entry.is_dir() {
            if (file_type != 0 && file_type != 0o040000) || entry.size() != 0 {
                return Err(archive_error("engine ZIP contains an invalid directory entry"));
            }
            fs::create_dir_all(&out).map_err(|e| archive_error(format!("engine ZIP directory: {e}")))?;
            continue;
        }
        if file_type != 0 && file_type != 0o100000 {
            return Err(archive_error("engine ZIP contains a non-regular file"));
        }
        let size = entry.size();
        expanded = expanded.checked_add(size).filter(|bytes| *bytes <= max_expanded)
            .ok_or_else(|| archive_error("engine archive expansion exceeds its limit"))?;
        if let Some(parent) = out.parent() {
            fs::create_dir_all(parent).map_err(|e| archive_error(format!("engine ZIP parent directory: {e}")))?;
        }
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&out).map_err(|e| archive_error(format!("engine ZIP entry creation: {e}")))?;
        let mut written = 0u64;
        loop {
            checkpoint()?;
            let n = entry.read(&mut buffer).map_err(|e| archive_error(format!("engine ZIP entry read: {e}")))?;
            if n == 0 { break; }
            written = written.checked_add(n as u64).filter(|bytes| *bytes <= size)
                .ok_or_else(|| archive_error("engine ZIP entry exceeds its declared expansion"))?;
            file.write_all(&buffer[..n]).map_err(|e| archive_error(format!("engine ZIP entry write: {e}")))?;
        }
        if written != size { return Err(archive_error("engine ZIP entry size does not match declaration")); }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let permissions = if mode & 0o111 != 0 { 0o700 } else { 0o600 };
            file.set_permissions(fs::Permissions::from_mode(permissions))
                .map_err(|e| archive_error(format!("engine ZIP entry permissions: {e}")))?;
        }
    }
    checkpoint()
}

fn safe_unzip(zip_path: &Path, dest: &Path, context: ProvisionContext<'_>) -> Result<(), YamPdfError> {
    safe_unzip_bounded(zip_path, dest, ENGINE_MAX_ARCHIVE_ENTRIES, ENGINE_MAX_EXPANDED_BYTES,
        context.phase_deadline(ENGINE_DOWNLOAD_TIMEOUT_MS), context.cancel)
}

/// The digest the pin expects (an env override allows a mirror, the pin is
/// the default). NEVER guessed, always read from the pin or its override.
fn expected_digest() -> String {
    std::env::var("YAMPDF_ENGINE_SHA256").unwrap_or_else(|_| ENGINE_SHA256.to_string())
}

/// Hex-encode a digest (sha2 returns a byte array without LowerHex).
fn hex(digest: &[u8]) -> String {
    let mut out = String::with_capacity(digest.len() * 2);
    for byte in digest {
        out.push_str(&format!("{byte:02x}"));
    }
    out
}

fn operation_timeout_ms(variable: &str, default_ms: u64) -> u64 {
    std::env::var(variable)
        .ok()
        .and_then(|value| value.parse::<u64>().ok())
        .filter(|value| *value > 0)
        .map(|value| value.min(default_ms))
        .unwrap_or(default_ms)
}

#[cfg(unix)]
extern "C" {
    fn kill(pid: i32, signal: i32) -> i32;
}

#[derive(Clone, Copy)]
struct ProcessIdentity {
    pid: u32,
    parent: u32,
    session: u32,
    start_ticks: u64,
}

struct OwnedProcessTree {
    root_pid: u32,
    owner_marker: String,
    processes: HashMap<u32, u64>,
    escaped_sessions: HashMap<u32, u64>,
}

impl OwnedProcessTree {
    fn new(root_pid: u32, owner_marker: String) -> Self {
        let mut tree = Self {
            root_pid,
            owner_marker,
            processes: HashMap::new(),
            escaped_sessions: HashMap::new(),
        };
        if let Some(identity) = process_identity(root_pid) {
            tree.remember(identity);
        }
        tree
    }

    fn refresh(&mut self) {
        #[cfg(target_os = "linux")]
        {
            let table = process_table();
            self.processes.retain(|pid, start_ticks| {
                table.get(pid).is_some_and(|process| process.start_ticks == *start_ticks)
            });
            self.escaped_sessions.retain(|session, start_ticks| {
                table.get(session).map_or(true, |leader| leader.start_ticks == *start_ticks)
            });
            for process in table.values() {
                if self.processes.get(&process.pid) == Some(&process.start_ticks) {
                    self.remember_session(*process);
                }
            }
            loop {
                let before = self.processes.len();
                for process in table.values() {
                    if self.processes.get(&process.pid) == Some(&process.start_ticks) {
                        continue;
                    }
                    let owned_by_parent = self.processes.contains_key(&process.parent);
                    let owned_by_session = self
                        .escaped_sessions
                        .get(&process.session)
                        .is_some_and(|start_ticks| {
                            table
                                .get(&process.session)
                                .map_or(true, |leader| leader.start_ticks == *start_ticks)
                        });
                    let owned_by_marker = process_has_owner(process.pid, &self.owner_marker);
                    if owned_by_parent || owned_by_session || owned_by_marker {
                        self.remember(*process);
                    }
                }
                if self.processes.len() == before {
                    break;
                }
            }
        }
    }

    fn terminate(&mut self) {
        self.refresh();
        #[cfg(unix)]
        for (pid, start_ticks) in self.processes.clone() {
            if process_identity(pid).is_some_and(|process| process.start_ticks == start_ticks) {
                unsafe {
                    kill(pid as i32, 9);
                }
            }
        }
    }

    fn remember(&mut self, process: ProcessIdentity) {
        self.processes.insert(process.pid, process.start_ticks);
        self.remember_session(process);
    }

    fn remember_session(&mut self, process: ProcessIdentity) {
        if process.pid != self.root_pid && process.session == process.pid {
            self.escaped_sessions.insert(process.session, process.start_ticks);
        }
    }
}

#[cfg(target_os = "linux")]
fn process_identity(pid: u32) -> Option<ProcessIdentity> {
    let stat = fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    let rest = stat.rsplit_once(") ")?.1;
    let fields: Vec<&str> = rest.split_whitespace().collect();
    Some(ProcessIdentity {
        pid,
        parent: fields.get(1)?.parse().ok()?,
        session: fields.get(3)?.parse().ok()?,
        start_ticks: fields.get(19)?.parse().ok()?,
    })
}

#[cfg(target_os = "linux")]
fn process_has_owner(pid: u32, owner_marker: &str) -> bool {
    let expected = format!("YAMPDF_AUX_OWNER={owner_marker}");
    fs::read(format!("/proc/{pid}/environ"))
        .is_ok_and(|environment| {
            environment
                .split(|byte| *byte == 0)
                .any(|entry| entry == expected.as_bytes())
        })
}

#[cfg(not(target_os = "linux"))]
fn process_identity(_pid: u32) -> Option<ProcessIdentity> {
    None
}

#[cfg(target_os = "linux")]
fn process_table() -> HashMap<u32, ProcessIdentity> {
    fs::read_dir("/proc")
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .filter_map(|entry| entry.file_name().to_str()?.parse::<u32>().ok())
        .filter_map(|pid| process_identity(pid).map(|process| (pid, process)))
        .collect()
}

#[cfg(not(windows))]
fn start_engine_verifier(bin: &Path, owner_marker: &str) -> std::io::Result<BrowserChild> {
    let mut command = Command::new(bin);
    command
        .arg("--version")
        .env("YAMPDF_AUX_OWNER", owner_marker)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    command.spawn()
}

#[cfg(windows)]
fn start_engine_verifier(bin: &Path, _owner_marker: &str) -> std::io::Result<BrowserChild> {
    BrowserChild::spawn(bin, &[std::ffi::OsStr::new("--version")], true)
}

fn reap_verifier_bounded(child: &mut BrowserChild, max_wait: Duration) {
    let deadline = Instant::now() + max_wait;
    loop {
        match child.try_wait() {
            Ok(Some(_)) | Err(_) => return,
            Ok(None) => {}
        }
        if Instant::now() >= deadline {
            return;
        }
        std::thread::sleep(Duration::from_millis(1));
    }
}

fn run_engine_version(bin: &Path, operation: &str, context: ProvisionContext<'_>) -> Result<Vec<u8>, YamPdfError> {
    context.checkpoint()?;
    let diagnostic_label = operation.replace('.', " ");
    let timeout_ms = operation_timeout_ms(
        "YAMPDF_ENGINE_VERIFY_TIMEOUT_MS",
        ENGINE_VERIFY_TIMEOUT_MS,
    );
    let sequence = AUXILIARY_OWNER_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let owner_marker = format!(
        "yampdf-{}-{timestamp:x}-{sequence:x}",
        std::process::id()
    );
    let deadline = context.phase_deadline(timeout_ms);
    let mut child = start_engine_verifier(bin, &owner_marker).map_err(|error| {
        YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} spawn failed: {error}"),
        )
    })?;
    let root_pid = child.id();
    let mut owned_tree = OwnedProcessTree::new(root_pid, owner_marker);
    let mut stdout_reader = capture_pipe(child.stdout.take(), ENGINE_AUX_OUTPUT_BYTES);
    let mut stderr_reader = capture_pipe(child.stderr.take(), ENGINE_AUX_OUTPUT_BYTES);
    let mut wait_error = None;
    let status = loop {
        owned_tree.refresh();
        stdout_reader.poll();
        stderr_reader.poll();
        if stdout_reader.overflowed() || stderr_reader.overflowed() {
            owned_tree.terminate();
            let _ = child.kill();
            reap_verifier_bounded(&mut child, Duration::from_millis(25));
            break None;
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                owned_tree.terminate();
                // Descendants can outlive the version process and keep pipes open.
                #[cfg(windows)]
                let _ = child.kill();
                break Some(status);
            }
            Ok(None) => {}
            Err(error) => {
                wait_error = Some(error);
                owned_tree.terminate();
                let _ = child.kill();
                reap_verifier_bounded(&mut child, Duration::from_millis(25));
                break None;
            }
        }
        if Instant::now() >= deadline || context.cancel.is_some_and(|flag| flag.load(Ordering::Acquire)) {
            owned_tree.terminate();
            let _ = child.kill();
            reap_verifier_bounded(&mut child, Duration::from_millis(25));
            break None;
        }
        std::thread::sleep(Duration::from_millis(2));
    };
    if status.is_none() {
        stdout_reader.cancel();
        stderr_reader.cancel();
    }
    const PIPE_DRAIN_GRACE: Duration = Duration::from_millis(50);
    #[cfg(target_os = "linux")]
    let remaining_drain = {
        // Keep tracking reparented children while they can still hold either
        // pipe. Use the existing combined budget for both pipes.
        let drain_deadline = Instant::now() + PIPE_DRAIN_GRACE * 2;
        loop {
            stdout_reader.poll();
            stderr_reader.poll();
            if (!stdout_reader.is_open() && !stderr_reader.is_open())
                || Instant::now() >= drain_deadline
            {
                break;
            }
            owned_tree.terminate();
            std::thread::sleep(Duration::from_millis(2));
        }
        Duration::ZERO
    };
    #[cfg(not(target_os = "linux"))]
    let remaining_drain = PIPE_DRAIN_GRACE;
    let stdout = stdout_reader.finish(remaining_drain);
    let stderr = stderr_reader.finish(remaining_drain);
    owned_tree.terminate();
    context.checkpoint()?;
    if stdout.overflow {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} stdout exceeded {ENGINE_AUX_OUTPUT_BYTES} bytes"),
        ));
    }
    if stderr.overflow {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} stderr exceeded {ENGINE_AUX_OUTPUT_BYTES} bytes"),
        ));
    }
    if let Some(error) = wait_error {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} wait failed: {error}"),
        ));
    }
    let Some(status) = status else {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} exceeded {timeout_ms} ms"),
        ));
    };
    if stdout.failed || stderr.failed {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} output read failed"),
        ));
    }
    if !status.success() {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            operation,
            format!("{diagnostic_label} exited unsuccessfully"),
        ));
    }
    Ok(stdout.bytes)
}

/// SHA-256 of a file on disk, hex-encoded.
fn file_digest(path: &Path) -> Result<String, YamPdfError> {
    file_digest_controlled(path, ProvisionContext::default_budget())
}

fn file_digest_controlled(path: &Path, context: ProvisionContext<'_>) -> Result<String, YamPdfError> {
    context.checkpoint()?;
    let timeout_ms = operation_timeout_ms(
        "YAMPDF_ENGINE_DIGEST_TIMEOUT_MS",
        ENGINE_DIGEST_TIMEOUT_MS,
    );
    let deadline = context.phase_deadline(timeout_ms);
    let mut file = open_owned_regular_file(path)
        .map_err(|e| YamPdfError::new(IO_ERROR, "engine.digest", format!("engine digest open: {e}")))?;
    let metadata = file.metadata()
        .map_err(|e| YamPdfError::new(IO_ERROR, "engine.digest", format!("engine digest metadata: {e}")))?;
    if !metadata.is_file() {
        return Err(YamPdfError::new(
            IO_ERROR,
            "engine.digest",
            "engine digest requires a regular file",
        ));
    }
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 65536];
    loop {
        context.checkpoint()?;
        if Instant::now() >= deadline {
            return Err(YamPdfError::new(
                ENGINE_UNAVAILABLE,
                "engine.digest",
                format!("engine digest exceeded {timeout_ms} ms"),
            ));
        }
        let n = file
            .read(&mut buf)
            .map_err(|e| YamPdfError::new(IO_ERROR, "engine.digest", format!("engine digest read: {e}")))?;
        context.checkpoint()?;
        if n == 0 {
            break;
        }
        if Instant::now() >= deadline {
            return Err(YamPdfError::new(
                ENGINE_UNAVAILABLE,
                "engine.digest",
                format!("engine digest exceeded {timeout_ms} ms"),
            ));
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex(&hasher.finalize()))
}

/// The activation record of the installed engine, if it is readable.
fn read_lockfile(path: &Path) -> Option<Value> {
    read_bounded_record(path, 4096).ok().and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
}

/// Verify an ALREADY-INSTALLED engine against the pin.
///
/// The download path proves the ARCHIVE. This proves the TREE that is
/// actually on disk, with mechanical facts only — never a guess:
///   1. the activation record attests the verified archive and the pinned
///      version (a cache from another pin is refused);
///   2. the binary's digest matches the one recorded at activation (a
///      replaced or corrupted engine is refused, not used silently);
///   3. only THEN the binary is executed, and it must report the pinned
///      version (the binary is the ground truth for its own version).
///
/// The ORDER is the guarantee: the digest is compared BEFORE the binary
/// runs, so a tampered engine is never executed. An activation that predates
/// the recorded binary digest is REFUSED as unproven — its record says
/// nothing about the bytes on disk, and the honest answer is to re-provision
/// from the verified archive, not to adopt whatever is there.
///
/// The digest is ALWAYS compared. A shortcut was tried here — the record
/// also carried the file's size and modification time, and an untouched file
/// skipped the comparison — and it is a TOCTOU weakness: whoever replaces
/// the binary can restore its modification time, so the comparison that
/// would have caught it would never run. The engine is 216 MB and the
/// comparison takes about a second: that second is the price of the
/// guarantee, and the guarantee is not optional.
fn verify_installed_at(bin: &Path, lock_path: &Path, expected_zip: &str) -> Result<(), YamPdfError> {
    verify_installed_controlled(bin, lock_path, expected_zip, ProvisionContext::default_budget())
}

fn verify_installed_controlled(bin: &Path, lock_path: &Path, expected_zip: &str, context: ProvisionContext<'_>) -> Result<(), YamPdfError> {
    context.checkpoint()?;
    let lock = read_lockfile(lock_path).ok_or_else(|| {
        YamPdfError::new(
            ENGINE_UNAVAILABLE,
            "engine",
            "installed engine has no activation record; re-provision it",
        )
    })?;
    let recorded_zip = lock.get("sha256").and_then(|v| v.as_str()).unwrap_or("");
    if recorded_zip != expected_zip {
        return Err(YamPdfError::new(
            ENGINE_VERSION_MISMATCH,
            "engine",
            format!(
                "installed engine was activated from a different archive (recorded {recorded_zip}, pin {expected_zip})"
            ),
        ));
    }
    let recorded_version = lock.get("version").and_then(|v| v.as_str()).unwrap_or("");
    if recorded_version != engine_version() {
        return Err(YamPdfError::new(
            ENGINE_VERSION_MISMATCH,
            "engine",
            format!("installed engine is version {recorded_version}, pin is {}", engine_version()),
        ));
    }
    // A revoked pin is refused BEFORE the binary is used, not only before a
    // download: a revoked engine must never run, however it got installed.
    if pin_is_revoked(engine_version()) {
        return Err(YamPdfError::new(
            SECURITY_POLICY,
            "engine",
            format!("pinned version {} is revoked", engine_version()),
        ));
    }
    // The digest is compared BEFORE the binary is executed. A record with no
    // recorded digest proves nothing about these bytes: refusing is honest,
    // adopting them would be trust on first use.
    let recorded_binary = lock.get("binarySha256").and_then(|v| v.as_str());
    let Some(recorded_binary) = recorded_binary else {
        return Err(YamPdfError::new(
            SECURITY_POLICY,
            "engine",
            "installed engine has no recorded binary digest (unproven); re-provision it from the verified archive",
        ));
    };
    // The digest is ALWAYS compared. A shortcut was tried here — the record
    // also carried the file's size and modification time, and an untouched
    // file skipped the comparison — and it is a TOCTOU weakness: whoever
    // replaces the binary can restore its modification time, so the
    // comparison that would have caught it would never run. The engine is
    // 216 MB and the comparison takes about a second: that second is the
    // price of the guarantee, and the guarantee is not optional.
    let current = file_digest_controlled(bin, context)?;
    if recorded_binary != current {
        return Err(YamPdfError::new(
            SECURITY_POLICY,
            "engine",
            format!("installed engine digest mismatch: recorded {recorded_binary}, on disk {current}"),
        ));
    }
    // Only a binary whose digest matches the recorded one is executed.
    verify_engine_version(bin, "engine.verify", "installed", context)
}

fn verify_engine_version(bin: &Path, operation: &str, state: &str, context: ProvisionContext<'_>) -> Result<(), YamPdfError> {
    let stdout = run_engine_version(bin, operation, context)?;
    let reported = String::from_utf8_lossy(&stdout);
    if !reported.contains(engine_version()) {
        return Err(YamPdfError::new(
            ENGINE_VERSION_MISMATCH,
            "engine",
            format!(
                "{state} engine reports {:?}, pin is {}",
                reported.trim(),
                engine_version()
            ),
        ));
    }
    Ok(())
}

/// The activation record that belongs to THIS binary.
///
/// The record and the binary are always in the same tree: the binary is
/// `<engine>/chrome-headless-shell-linux64/chrome-headless-shell` and the
/// record is `<engine>/engine.lock.json`. Looking the record up beside the
/// binary (instead of at a fixed cache root) is what makes the verification
/// hold in a worktree, where the engine is found by walking up to another
/// checkout's cache.
fn lock_file_for(bin: &Path) -> Option<PathBuf> {
    let engine_dir = bin.parent()?.parent()?;
    Some(engine_dir.join("engine.lock.json"))
}

/// Verify an engine that lives in the MANAGED CACHE.
///
/// The cache is the path the renderer uses, so this is the gate that decides
/// whether a render may run: the activation record of that cache must attest
/// the pinned archive and version, and the binary's digest must match the one
/// recorded at activation. A binary found elsewhere (an operator override, a
/// packaged copy without a record) is NOT a managed cache and is not
/// verified here — the caller decides what an explicit approval means.
pub(crate) fn verify_managed_engine_controlled(bin: &Path, deadline: Instant, cancel: &AtomicBool) -> Result<(), YamPdfError> {
    let lock = lock_file_for(bin).ok_or_else(|| {
        YamPdfError::new(
            ENGINE_UNAVAILABLE,
            "engine",
            format!(
                "engine at {} is not in a managed cache tree; it has no activation record",
                bin.display()
            ),
        )
    })?;
    if !lock.exists() {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            "engine",
            format!(
                "installed engine has no activation record ({}); re-provision it",
                lock.display()
            ),
        ));
    }
    // The automatic renderer can never inherit a CLI mirror or digest override.
    verify_installed_controlled(bin, &lock, ENGINE_SHA256, ProvisionContext { deadline, cancel: Some(cancel) })
}

/// Download within a request budget and compute the archive hash before extraction.
fn download_verified(url: &str, dest: &Path, context: ProvisionContext<'_>) -> Result<String, YamPdfError> {
    let timeout_ms = context.phase_timeout_ms(operation_timeout_ms("YAMPDF_ENGINE_DOWNLOAD_TIMEOUT_MS", ENGINE_DOWNLOAD_TIMEOUT_MS))?;
    let connect_ms = ENGINE_CONNECT_TIMEOUT_MS.min(timeout_ms);
    crate::io::verified_download_service::download_controlled(
        url,
        dest,
        crate::io::verified_download_service::DownloadPolicy {
            operation: "engine",
            transport_error_code: ENGINE_UNAVAILABLE,
            timeout_ms,
            connect_timeout_ms: connect_ms,
            max_bytes: ENGINE_MAX_BYTES,
            expected_bytes: None,
            expected_sha256: None,
            create_new: true,
        },
        || context.checkpoint(),
    )
}

fn activation_io(context: &str, error: std::io::Error) -> YamPdfError {
    YamPdfError::new(IO_ERROR, "engine", format!("{context}: {error}"))
}

fn move_existing(from: &Path, to: &Path) -> std::io::Result<bool> {
    match fs::symlink_metadata(from) {
        Ok(_) => { fs::rename(from, to)?; Ok(true) }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

const ENGINE_STAGING_PREFIX: &str = ".tmp-engine-";
const ENGINE_STAGING_MARKER: &[u8] = b"YamPdf engine provisioning v1";

fn path_present(path: &Path) -> std::io::Result<bool> {
    match fs::symlink_metadata(path) {
        Ok(_) => Ok(true),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

/// The kernel lock excludes another active provisioner. Recognize only our
/// private staging directories with an exact owned marker; an arbitrary
/// matching filename or symlink is never enough to clean a directory.
fn owned_staging_directories(root: &Path) -> std::io::Result<Vec<PathBuf>> {
    let mut owned = Vec::new();
    for (index, entry) in fs::read_dir(root)?.enumerate() {
        if index >= 4096 { return Err(std::io::Error::other("engine cache directory has too many entries")); }
        let entry = entry?;
        let name = entry.file_name();
        if !name.to_string_lossy().starts_with(ENGINE_STAGING_PREFIX) { continue; }
        let path = entry.path();
        if read_bounded_record(&path.join(".owner"), 128).is_ok_and(|bytes| bytes == ENGINE_STAGING_MARKER) {
            owned.push(path);
        }
    }
    Ok(owned)
}

fn create_engine_staging(root: &Path) -> std::io::Result<TempDir> {
    let staging = TempDir::create(root, ENGINE_STAGING_PREFIX)?;
    let mut marker = create_private_file(&staging.path().join(".owner"))?;
    marker.write_all(ENGINE_STAGING_MARKER)?;
    marker.sync_all()?;
    Ok(staging)
}

/// Recover a crash between the tree and record renames. The previous pair
/// remains in the exact transaction directory. If any recovery is ambiguous,
/// preserve every file and let an operator inspect the private cache.
fn recover_engine_staging(paths: &EnginePaths, target: &Path) -> std::io::Result<()> {
    let owned = owned_staging_directories(&paths.root)?;
    let mut backups = Vec::new();
    for stage in owned {
        if path_present(&stage.join("previous-tree"))? || path_present(&stage.join("previous-record.json"))? {
            backups.push(stage);
        } else {
            ensure_private_directory(&stage)?;
            fs::remove_dir_all(stage)?;
        }
    }
    if path_present(&paths.record)? || backups.is_empty() { return Ok(()); }
    if backups.len() != 1 { return Err(std::io::Error::other("multiple interrupted engine activations; recovery is ambiguous")); }
    let stage = &backups[0];
    ensure_private_directory(stage)?;
    let previous_tree = stage.join("previous-tree");
    if path_present(&previous_tree)? {
        if path_present(target)? {
            let interrupted = stage.join("interrupted-replacement");
            if path_present(&interrupted)? { return Err(std::io::Error::other("ambiguous interrupted engine replacement")); }
            fs::rename(target, interrupted)?;
        }
        fs::rename(&previous_tree, target)?;
    }
    // Recover the old activation record last. The restored tree still goes
    // through the normal pin/digest/version proof before it can ever execute.
    let previous_record = stage.join("previous-record.json");
    if path_present(&previous_record)? { fs::rename(previous_record, &paths.record)?; }
    fs::remove_dir_all(stage)
}

fn cleanup_engine_staging(root: &Path) -> std::io::Result<()> {
    for stage in owned_staging_directories(root)? {
        ensure_private_directory(&stage)?;
        fs::remove_dir_all(stage)?;
    }
    Ok(())
}

/// The verified replacement is fully staged before either existing path is
/// moved. Publish the activation record last: no partial tree is trusted.
/// If a rename fails, restore the previous pair; keep the private recovery
/// directory if even rollback cannot be completed.
fn activate_engine(paths: &EnginePaths, target: &Path, new_tree: &Path, new_record: &Path, staging: TempDir) -> Result<(), YamPdfError> {
    let previous_tree = staging.path().join("previous-tree");
    let previous_record = staging.path().join("previous-record.json");
    let mut record_moved = false;
    let mut tree_moved = false;
    let mut replacement_moved = false;
    let result = (|| -> std::io::Result<()> {
        record_moved = move_existing(&paths.record, &previous_record)?;
        tree_moved = move_existing(target, &previous_tree)?;
        fs::rename(new_tree, target)?;
        replacement_moved = true;
        fs::rename(new_record, &paths.record)?;
        Ok(())
    })();
    if let Err(error) = result {
        let rollback = (|| -> std::io::Result<()> {
            if replacement_moved { fs::rename(target, new_tree)?; }
            if tree_moved { fs::rename(&previous_tree, target)?; }
            if record_moved { fs::rename(&previous_record, &paths.record)?; }
            Ok(())
        })();
        if let Err(rollback_error) = rollback {
            let preserved = staging.release();
            return Err(YamPdfError::new(IO_ERROR, "engine", format!("engine activation failed: {error}; rollback failed: {rollback_error}; recovery kept at {}", preserved.display())));
        }
        return Err(activation_io("engine activation failed", error));
    }
    Ok(())
}

/// Explicit legacy CLI mirrors stay available for a recognized package home.
/// A normal installation or render-managed provision always uses the manifest.
pub fn ensure_engine_managed(policy: &str) -> Result<PathBuf, YamPdfError> {
    let paths = engine_paths()?;
    if paths.legacy && (std::env::var_os("YAMPDF_ENGINE_URL").is_some() || std::env::var_os("YAMPDF_ENGINE_SHA256").is_some()) {
        let pin = require_host_target()?;
        let url = std::env::var("YAMPDF_ENGINE_URL").unwrap_or_else(|_| pin.url.clone());
        return provision_engine(policy, paths, &url, &expected_digest(), ProvisionContext::default_budget());
    }
    let cancel = AtomicBool::new(false);
    ensure_pinned_engine_managed(policy, Instant::now() + ENGINE_PROVISION_TIMEOUT, &cancel)
}

pub(crate) fn ensure_pinned_engine_managed(policy: &str, deadline: Instant, cancel: &AtomicBool) -> Result<PathBuf, YamPdfError> {
    let pin = require_host_target()?;
    provision_engine(policy, engine_paths()?, &pin.url, &pin.sha256, ProvisionContext { deadline: deadline.min(Instant::now() + ENGINE_PROVISION_TIMEOUT), cancel: Some(cancel) })
}

fn provision_engine(policy: &str, paths: EnginePaths, url: &str, expected: &str, context: ProvisionContext<'_>) -> Result<PathBuf, YamPdfError> {
    context.checkpoint()?;
    let offline = offline_requested(policy == "offline", std::env::var("YAMPDF_OFFLINE").ok().as_deref());
    let pin = require_host_target()?;
    // The status is a report for humans, not the proof. Hash the existing
    // binary before trusting it and avoid a second verification on the hot path.
    if paths.bin.exists() {
        match verify_installed_controlled(&paths.bin, &paths.record, expected, context) {
            Ok(()) if offline || owned_staging_directories(&paths.root).is_ok_and(|stages| stages.is_empty()) => return Ok(paths.bin),
            Ok(()) => {},
            Err(e) if offline => return Err(e),
            Err(_) => { context.checkpoint()?; wait_at_test_invalid_cache_barrier(&paths.root)?; },
        }
    }
    if offline {
        return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "offline policy: no provisioned engine and no download permitted"));
    }
    if pin_is_revoked(engine_version()) {
        return Err(YamPdfError::new(SECURITY_POLICY, "engine", format!("pinned version {} is revoked", engine_version())));
    }
    let root = &paths.root;
    ensure_private_directory(root).map_err(|e| YamPdfError::new(SECURITY_POLICY, "engine", format!("unsafe engine cache directory: {e}")))?;
    let _lock = provision_lock_service::acquire_controlled(root, Duration::from_millis(context.phase_timeout_ms(120_000)?), context.cancel)
        .map_err(|error| context.checkpoint().err().unwrap_or_else(|| activation_io("provisioning lock", error)))?;
    context.checkpoint()?;
    let target = root.join(&pin.archive_root);
    recover_engine_staging(&paths, &target).map_err(|e| activation_io("recover interrupted engine activation", e))?;
    // Another process may have activated a verified engine while this one waited.
    if paths.bin.exists() && verify_installed_controlled(&paths.bin, &paths.record, expected, context).is_ok() {
        cleanup_engine_staging(root).map_err(|e| activation_io("clean stale engine staging", e))?;
        return Ok(paths.bin);
    }
    let staging = create_engine_staging(root).map_err(|e| activation_io("engine staging directory", e))?;
    let zip_path = staging.path().join("engine.zip");
    context.checkpoint()?;
    let digest = download_verified(url, &zip_path, context)?;
    context.checkpoint()?;
    if digest != expected {
        return Err(YamPdfError::new(ENGINE_VERSION_MISMATCH, "engine", format!("checksum mismatch: expected {expected}, got {digest} — nothing activated")));
    }
    let extract = staging.path().join("extracted");
    safe_unzip(&zip_path, &extract, context)?;
    let archive_path = archive_relative_path(pin);
    let new_bin = extract.join(&archive_path);
    if !new_bin.exists() {
        return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "engine", "archive does not contain the expected binary"));
    }
    let binary_digest = file_digest_controlled(&new_bin, context)?;
    verify_engine_version(&new_bin, "engine.provision", "provisioned", context)?;
    if file_digest_controlled(&new_bin, context)? != binary_digest {
        return Err(YamPdfError::new(SECURITY_POLICY, "engine", "engine binary changed while verifying the staged activation"));
    }
    let lockfile = json!({
        "version": engine_version(),
        "sha256": digest,
        "binarySha256": binary_digest,
        "activatedAt": chrono_lite_now(),
    });
    let new_record = staging.path().join("engine.lock.json");
    {
        let mut file = create_private_file(&new_record).map_err(|e| activation_io("stage activation record", e))?;
        file.write_all(&serde_json::to_vec_pretty(&lockfile).expect("engine record is JSON"))
            .and_then(|_| file.sync_all()).map_err(|e| activation_io("write activation record", e))?;
    }
    // Record a replacement only under the lock and only with a fully verified
    // new candidate. Until this point, a failed download leaves previous bytes
    // and record intact.
    if target.exists() || paths.record.exists() { record_test_lifecycle("purge", root)?; }
    context.checkpoint()?;
    activate_engine(&paths, &target, &extract.join(&pin.archive_root), &new_record, staging)?;
    if let Err(error) = cleanup_engine_staging(root) { eprintln!("[YamPdf engine] unable to clean a stale owned staging directory: {error}"); }
    Ok(paths.bin)
}

/// ISO-8601 UTC timestamp without a chrono dependency (system time only).
fn chrono_lite_now() -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs();
    // civil-from-days algorithm (Howard Hinnant)
    let days = (secs / 86400) as i64;
    let rem = secs % 86400;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rem / 3600, (rem % 3600) / 60, rem % 60)
}

/// CLI entry used by tools/scripts/engine/*.script.ts (thin Bun wrappers).
/// args: status|path [policy] | ensure [policy]  → JSON on stdout, exit 0/1.
pub fn cli(args: &[String]) -> i32 {
    let cmd = args.first().map(String::as_str).unwrap_or("status");
    let policy = args.get(1).map(String::as_str).unwrap_or("pinned");
    match cmd {
        "status" => {
            println!("{}", engine_status(policy).to_json());
            0
        }
        "path" => match engine_paths() {
            Ok(paths) => { println!("{}", json!({"path":paths.bin.to_string_lossy()})); 0 }
            Err(e) => { eprintln!("{}", e.to_json()); 1 }
        },
        "ensure" => match ensure_engine_managed(policy) {
            Ok(p) => { println!("{}", json!({"ok":true,"path":p.to_string_lossy()})); 0 }
            Err(e) => { eprintln!("{}", e.to_json()); 1 }
        },
        "pin" => {
            if let Some(pin) = host_target() {
                println!("{}", json!({"version":engine_version(),"sha256":pin.sha256,"url":pin.url,"maxBytes":manifest().max_archive_bytes,"revoked":manifest().revoked}));
                0
            } else {
                eprintln!("no verified managed browser pin exists for this OS/ABI");
                1
            }
        }
        "verify" => match engine_paths().and_then(|paths| {
            let expected = if paths.legacy { expected_digest() } else { ENGINE_SHA256.to_string() };
            verify_installed_at(&paths.bin, &paths.record, &expected)?;
            Ok((paths.bin, expected))
        }) {
            Ok((path, expected)) => {
                println!("{}", json!({"ok":true,"version":engine_version(),"sha256":expected,"path":path.to_string_lossy()}));
                0
            }
            Err(e) => { eprintln!("{}", e.to_json()); 1 }
        },
        _ => { eprintln!("usage: yampdf-engine <status|path|ensure|pin|verify> [policy]"); 2 }
    }
}

/// Home helper re-exported for the CLI bin.
pub fn home() -> PathBuf { package_home() }

#[cfg(test)]
mod tests {
    use super::*;

    fn zip_fixture(path: &Path, members: &[(&str, &[u8])]) {
        let mut writer = zip::ZipWriter::new(fs::File::create(path).unwrap());
        let options = zip::write::SimpleFileOptions::default().unix_permissions(0o755);
        for (name, bytes) in members {
            writer.start_file(*name, options).unwrap();
            writer.write_all(bytes).unwrap();
        }
        writer.finish().unwrap();
    }

    #[test]
    fn engine_cache_context_distinguishes_source_from_installed_caller() {
        let temp = TempDir::create(&std::env::temp_dir(), "engine-cache-context-").unwrap();
        let source = temp.path().join("source");
        fs::create_dir_all(source.join(".git")).unwrap();
        fs::create_dir_all(source.join("product/yampdf/core")).unwrap();
        fs::write(source.join("product/yampdf/core/Cargo.toml"), b"[package]\n").unwrap();
        let installed = temp.path().join("installed");
        fs::create_dir_all(&installed).unwrap();

        assert!(engine_cache_uses_legacy_home(&source));
        assert!(!engine_cache_uses_legacy_home(&installed));
        assert!(!installed.join(".cache").exists());
    }

    #[test]
    fn source_classifier_requires_the_core_manifest() {
        let temp = TempDir::create(&std::env::temp_dir(), "engine-source-classifier-").unwrap();
        let candidate = temp.path().join("candidate");
        fs::create_dir_all(candidate.join(".git")).unwrap();
        fs::create_dir_all(candidate.join("product/yampdf/core")).unwrap();
        assert!(!is_source_checkout(&candidate));
        fs::write(candidate.join("product/yampdf/core/Cargo.toml"), b"[package]\n").unwrap();
        assert!(is_source_checkout(&candidate));
    }

    #[test]
    fn engine_zip_preflight_bounds_index_count_and_metadata_before_indexing() {
        let temp = TempDir::create(&std::env::temp_dir(), "engine-zip-preflight-").unwrap();
        let archive = temp.path().join("engine.zip");
        zip_fixture(&archive, &[("engine/first", b"x"), ("engine/second", b"y")]);
        let error = preflight_zip_directory(&mut fs::File::open(&archive).unwrap(), 1, 1024, || Ok(())).unwrap_err();
        assert!(error.to_string().contains("too many entries"));
        let error = preflight_zip_directory(&mut fs::File::open(&archive).unwrap(), 2, 16, || Ok(())).unwrap_err();
        assert!(error.to_string().contains("central-directory metadata"));
        preflight_zip_directory(&mut fs::File::open(&archive).unwrap(), 2, 1024, || Ok(())).unwrap();
    }

    #[test]
    fn engine_zip_streams_regular_members_with_limits_and_private_permissions() {
        let temp = crate::io::process_guard::TempDir::create(&std::env::temp_dir(), "engine-zip-").unwrap();
        let archive = temp.path().join("engine.zip");
        let first = vec![b'x'; 65_537];
        zip_fixture(&archive, &[("engine/shell", &first), ("engine/locales/en.pak", b"pack")]);
        let out = temp.path().join("extract");
        let deadline = Instant::now() + Duration::from_secs(30);
        safe_unzip_bounded(&archive, &out, 2, 65_541, deadline, None).unwrap();
        assert_eq!(fs::read(out.join("engine/shell")).unwrap(), first);
        assert_eq!(fs::read(out.join("engine/locales/en.pak")).unwrap(), b"pack");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(fs::metadata(out.join("engine/shell")).unwrap().permissions().mode() & 0o7777, 0o700);
        }
        let error = safe_unzip_bounded(&archive, &temp.path().join("entry-limit"), 1, 65_541, deadline, None).unwrap_err();
        assert!(error.message.contains("too many entries"));
        let error = safe_unzip_bounded(&archive, &temp.path().join("byte-limit"), 2, 65_540, deadline, None).unwrap_err();
        assert!(error.message.contains("expansion exceeds"));
        let error = safe_unzip_bounded(&archive, &temp.path().join("deadline"), 2, 65_541, Instant::now(), None).unwrap_err();
        assert!(error.message.contains("deadline"));
        assert!(!temp.path().join("deadline").exists());
        let cancelled = AtomicBool::new(true);
        let error = safe_unzip_bounded(&archive, &temp.path().join("cancelled"), 2, 65_541, deadline, Some(&cancelled)).unwrap_err();
        assert_eq!(error.code, CANCELLED);
        assert!(!temp.path().join("cancelled").exists());
        let context = ProvisionContext { deadline, cancel: Some(&cancelled) };
        assert_eq!(file_digest_controlled(&archive, context).unwrap_err().code, CANCELLED);
    }

    #[test]
    fn engine_zip_refuses_portable_path_conflicts_and_duplicate_headers() {
        let temp = crate::io::process_guard::TempDir::create(&std::env::temp_dir(), "engine-zip-path-").unwrap();
        let archive = temp.path().join("engine.zip");
        let deadline = Instant::now() + Duration::from_secs(30);
        for (index, unsafe_name) in ["C:/outside", "engine/../outside", "engine/..\\outside", "engine/NUL.txt"].into_iter().enumerate() {
            zip_fixture(&archive, &[(unsafe_name, b"bad")]);
            let error = safe_unzip_bounded(&archive, &temp.path().join(format!("bad-{index}")), 10, 1024, deadline, None).unwrap_err();
            assert!(error.message.contains("unsafe path"), "{}", error.message);
        }
        zip_fixture(&archive, &[("Engine/first", b"x"), ("engine/second", b"y")]);
        let error = safe_unzip_bounded(&archive, &temp.path().join("case"), 10, 1024, deadline, None).unwrap_err();
        assert!(error.message.contains("case-colliding"));
        zip_fixture(&archive, &[("engine/first", b"x"), ("engine/other", b"y")]);
        // Replace the same-length name in both local and central headers to
        // construct an exact duplicate that ZipWriter itself refuses to create.
        let mut bytes = fs::read(&archive).unwrap();
        let from = b"engine/other";
        let to = b"engine/first";
        let mut at = 0;
        let mut replacements = 0;
        while let Some(offset) = bytes[at..].windows(from.len()).position(|window| window == from) {
            at += offset;
            bytes[at..at + to.len()].copy_from_slice(to);
            at += to.len();
            replacements += 1;
        }
        assert_eq!(replacements, 2);
        fs::write(&archive, bytes).unwrap();
        let error = safe_unzip_bounded(&archive, &temp.path().join("duplicate"), 10, 1024, deadline, None).unwrap_err();
        assert!(error.message.contains("duplicate"));
        assert!(!temp.path().join("duplicate").exists());
        let mut writer = zip::ZipWriter::new(fs::File::create(&archive).unwrap());
        writer.add_symlink("engine/link", "../../outside", zip::write::SimpleFileOptions::default()).unwrap();
        writer.finish().unwrap();
        let error = safe_unzip_bounded(&archive, &temp.path().join("symlink"), 10, 1024, deadline, None).unwrap_err();
        assert!(error.message.contains("non-regular file"));
        assert!(!temp.path().join("symlink/engine/link").exists());
    }

    #[test]
    fn activation_rollback_restores_previous_tree_and_record_on_final_rename_failure() {
        let parent = TempDir::create(&std::env::temp_dir(), "engine-activation-").unwrap();
        let root = parent.path().to_path_buf();
        let target = root.join("archive");
        fs::create_dir(&target).unwrap();
        let bin = target.join("shell");
        fs::write(&bin, b"previous verified tree").unwrap();
        let record = root.join("engine.lock.json");
        fs::write(&record, b"previous verified record").unwrap();
        let paths = EnginePaths { root: root.clone(), bin, record, legacy: false };
        let staging = TempDir::create(&root, ".tmp-engine-").unwrap();
        let staged_path = staging.path().to_path_buf();
        let new_tree = staged_path.join("new");
        fs::create_dir(&new_tree).unwrap();
        fs::write(new_tree.join("shell"), b"new tree").unwrap();
        let missing_record = staged_path.join("missing-record.json");
        let error = activate_engine(&paths, &target, &new_tree, &missing_record, staging).unwrap_err();
        assert_eq!(error.code, IO_ERROR);
        assert_eq!(fs::read(&paths.bin).unwrap(), b"previous verified tree");
        assert_eq!(fs::read(&paths.record).unwrap(), b"previous verified record");
        assert!(!staged_path.exists());
    }

    #[test]
    fn interrupted_activation_recovers_previous_pair_and_leaves_unowned_scratch() {
        let parent = TempDir::create(&std::env::temp_dir(), "engine-recovery-").unwrap();
        let root = parent.path().to_path_buf();
        let target = root.join("archive");
        fs::create_dir(&target).unwrap();
        fs::write(target.join("shell"), b"interrupted new tree").unwrap();
        let paths = EnginePaths { root: root.clone(), bin: target.join("shell"), record: root.join("engine.lock.json"), legacy: false };
        let staging = create_engine_staging(&root).unwrap().release();
        let previous = staging.join("previous-tree");
        fs::create_dir(&previous).unwrap();
        fs::write(previous.join("shell"), b"previous tree").unwrap();
        fs::write(staging.join("previous-record.json"), b"previous record").unwrap();
        let unowned = root.join(".tmp-engine-unrecognized");
        fs::create_dir(&unowned).unwrap();
        fs::write(unowned.join("keep"), b"not ours").unwrap();
        let abandoned_download = create_engine_staging(&root).unwrap().release();
        fs::write(abandoned_download.join("engine.zip"), b"partial download").unwrap();
        recover_engine_staging(&paths, &target).unwrap();
        assert_eq!(fs::read(&paths.bin).unwrap(), b"previous tree");
        assert_eq!(fs::read(&paths.record).unwrap(), b"previous record");
        assert!(!staging.exists());
        assert!(!abandoned_download.exists());
        assert!(unowned.join("keep").exists());
    }

    #[cfg(unix)]
    #[test]
    fn verifier_reads_already_buffered_output_after_child_exit() {
        let mut child = Command::new("/bin/sh")
            .args(["-c", "printf 'Chrome Headless Shell synthetic\\n'"])
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        assert!(child.wait().unwrap().success());
        let pipe = capture_pipe(child.stdout.take(), ENGINE_AUX_OUTPUT_BYTES).finish(Duration::ZERO);
        assert_eq!(pipe.bytes, b"Chrome Headless Shell synthetic\n");
        assert!(!pipe.failed && !pipe.overflow);
    }

    #[cfg(unix)]
    #[test]
    fn verifier_rejects_an_incomplete_nonblocking_read() {
        let (_writer, reader) = std::os::unix::net::UnixStream::pair().unwrap();
        let pipe = capture_pipe(Some(reader), ENGINE_AUX_OUTPUT_BYTES).finish(Duration::ZERO);
        assert!(pipe.failed);
    }

    #[test]
    fn verifier_capture_keeps_the_output_cap() {
        let mut pipe = CapturedPipe::default();
        let mut input = std::io::Cursor::new(vec![b'x'; ENGINE_AUX_OUTPUT_BYTES + 1]);
        let mut chunk = [0; 8192];
        while !pipe.overflow {
            assert_ne!(pipe.read_chunk(&mut input, &mut chunk, ENGINE_AUX_OUTPUT_BYTES).unwrap(), 0);
        }
        assert_eq!(pipe.bytes.len(), ENGINE_AUX_OUTPUT_BYTES);
    }

    use std::path::PathBuf;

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
    ///
    /// `name` keeps two engines apart: overwriting the same path would also
    /// change its digest, and the test would prove the wrong thing.
    fn fake_engine(dir: &Path, reported: &str) -> PathBuf {
        fake_engine_named(dir, reported, "chrome-headless-shell")
    }

    fn fake_engine_named(dir: &Path, reported: &str, name: &str) -> PathBuf {
        let bin = dir.join(name);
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

    fn write_lock(dir: &Path, value: Value) -> PathBuf {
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
            file_digest(&f).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn installed_engine_must_report_the_pinned_version() {
        let dir = temp_dir("verify");
        let bin = fake_engine(&dir, engine_version());
        let lock = write_lock(
            &dir,
            json!({
                "version": engine_version(),
                "sha256": expected_digest().as_str(),
                "binarySha256": file_digest(&bin).unwrap(),
            }),
        );
        assert!(verify_installed_at(&bin, &lock, ENGINE_SHA256).is_ok());

        // A binary that reports another version is refused. It is a DIFFERENT
        // file with its own digest, so the refusal is about the version it
        // reports and not about a digest that changed under the test.
        let other_dir = dir.join("other");
        fs::create_dir_all(&other_dir).unwrap();
        let other = fake_engine_named(&other_dir, "1.2.3.4", "chrome-headless-shell");
        let other_lock = write_lock(
            &other_dir,
            json!({
                "version": engine_version(),
                "sha256": expected_digest().as_str(),
                "binarySha256": file_digest(&other).unwrap(),
            }),
        );
        let e = verify_installed_at(&other, &other_lock, ENGINE_SHA256).unwrap_err();
        assert_eq!(e.code, ENGINE_VERSION_MISMATCH);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn installed_engine_from_another_pin_is_refused() {
        let dir = temp_dir("pin");
        let bin = fake_engine(&dir, engine_version());
        let lock = write_lock(
            &dir,
            json!({"version": engine_version(), "sha256": "0".repeat(64)}),
        );
        let e = verify_installed_at(&bin, &lock, ENGINE_SHA256).unwrap_err();
        assert_eq!(e.code, ENGINE_VERSION_MISMATCH);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_replaced_engine_is_refused_by_its_digest() {
        let dir = temp_dir("tamper");
        let bin = fake_engine(&dir, engine_version());
        let lock = write_lock(
            &dir,
            json!({
                "version": engine_version(),
                "sha256": expected_digest().as_str(),
                "binarySha256": "0".repeat(64),
            }),
        );
        let e = verify_installed_at(&bin, &lock, ENGINE_SHA256).unwrap_err();
        assert_eq!(e.code, SECURITY_POLICY);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn an_unproven_activation_is_refused_and_never_adopted() {
        // A record with no recorded binary digest says NOTHING about the
        // bytes on disk: adopting them would be trust on first use. The
        // honest answer is to re-provision from the verified archive.
        let dir = temp_dir("adopt");
        let bin = fake_engine(&dir, engine_version());
        let lock = write_lock(
            &dir,
            json!({"version": engine_version(), "sha256": ENGINE_SHA256}),
        );
        let e = verify_installed_at(&bin, &lock, ENGINE_SHA256).unwrap_err();
        assert_eq!(e.code, SECURITY_POLICY);
        assert!(
            e.message.contains("no recorded binary digest"),
            "the error must name the cause: {}",
            e.message
        );
        // The refusal does not adopt the bytes: the record is untouched.
        let recorded = fs::read_to_string(&lock).unwrap();
        assert!(
            !recorded.contains("binarySha256"),
            "a refused activation must not adopt the digest: {recorded}"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_recorded_digest_is_enforced_on_every_later_run() {
        let dir = temp_dir("enforce");
        let bin = fake_engine(&dir, engine_version());
        let lock = write_lock(
            &dir,
            json!({
                "version": engine_version(),
                "sha256": expected_digest().as_str(),
                "binarySha256": file_digest(&bin).unwrap(),
            }),
        );
        // First run: the verified engine passes.
        assert!(verify_installed_at(&bin, &lock, ENGINE_SHA256).is_ok());
        // A replaced engine is refused: the recorded digest still holds.
        fs::write(
            &bin,
            format!("#!/bin/sh\necho \"Chrome Headless Shell {}\" # tampered\n", engine_version()),
        )
        .unwrap();
        let e = verify_installed_at(&bin, &lock, ENGINE_SHA256).unwrap_err();
        assert_eq!(e.code, SECURITY_POLICY);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn an_engine_without_activation_record_is_refused() {
        let dir = temp_dir("nolock");
        let bin = fake_engine(&dir, engine_version());
        let lock = dir.join("engine.lock.json");
        let e = verify_installed_at(&bin, &lock, ENGINE_SHA256).unwrap_err();
        assert_eq!(e.code, ENGINE_UNAVAILABLE);
        let _ = fs::remove_dir_all(&dir);
    }
}
