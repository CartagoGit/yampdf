//! Engine discovery + provisioning check — Rust mirror of
//! pinned policy and package-home layout.
//! No PATH search. Validated managed render requests may provision the exact
//! pinned engine through the shared native manager.

use std::{path::{Path, PathBuf}, sync::atomic::AtomicBool, time::Instant};

use crate::contract::errors_constant::{YamPdfError, ENGINE_UNAVAILABLE};
use crate::contract::job_contract::EnginePolicy;
use crate::engine::engine_manager_service;
use crate::io::user_cache_service::offline_requested;

fn engine_relative_path() -> Option<String> {
    crate::engine::engine_toolchain::host_target().map(crate::engine::engine_toolchain::archive_relative_path)
        .map(|relative| format!(".cache/yampdf/engine/{relative}"))
}

/// Product or repository home: an explicit YAMPDF_HOME, otherwise the source
/// checkout root when available, or the extracted package root.
pub fn package_home() -> PathBuf {
    if let Ok(env) = std::env::var("YAMPDF_HOME") {
        let p = PathBuf::from(&env);
        if p.join("core").exists() || p.join("product/yampdf/core").exists() { return p; }
    }
    let start = std::env::var("CARGO_MANIFEST_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default());
    package_home_from(start)
}

fn package_home_from(start: PathBuf) -> PathBuf {
    // Keep source builds rooted at the actual repository so the managed cache
    // and the Sass toolbox wrapper stay outside product/yampdf. Archives have
    // no .git directory and retain their package root containing core/.
    let mut dir = start;
    let mut package_root = None;
    for _ in 0..10 {
        if dir.join(".git").exists()
            && (dir.join("core").exists() || dir.join("product/yampdf/core").exists())
        {
            return dir;
        }
        if package_root.is_none() && dir.join("core").exists() {
            package_root = Some(dir.clone());
        }
        if !dir.pop() { break; }
    }
    package_root.unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
}

/// Cache root for staging (<home>/.cache/yampdf), created on demand.
pub fn cache_dir() -> PathBuf {
    let dir = package_home().join(".cache/yampdf");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

/// Explicit approved engine (YAMPDF_ENGINE), provisioned cache, packaged
/// layout, or worktree walk-up. None means
/// ENGINE_UNAVAILABLE is the honest answer.
pub fn resolve_engine() -> Option<PathBuf> {
    // YAMPDF_CHROME is the binding-level override (ClientOptions.enginePath);
    // YAMPDF_ENGINE is the operator-level one. Both are explicit approvals.
    for var in ["YAMPDF_ENGINE", "YAMPDF_CHROME"] {
        if let Some(env) = std::env::var_os(var) {
            let p = PathBuf::from(env);
            return if p.exists() { Some(p) } else { None };
        }
    }
    if let Ok(candidate) = engine_manager_service::pinned_engine_candidate() {
        if candidate.exists() { return Some(candidate); }
    }
    let relative = engine_relative_path()?;
    let home = package_home();
    if !engine_manager_service::engine_cache_uses_legacy_home(&home) { return None; }
    let local = home.join(&relative);
    if local.exists() { return Some(local); }
    let packaged = home.join("engine/chrome-headless-shell");
    if packaged.exists() { return Some(packaged); }
    let mut dir: &Path = &home;
    for _ in 0..8 {
        let Some(parent) = dir.parent() else { break };
        if parent == dir { break; }
        dir = parent;
        let candidate = dir.join(&relative);
        if candidate.exists() { return Some(candidate); }
    }
    None
}

/// Resolve or fail with the stable code (pinned/offline never download).
pub fn ensure_engine(policy: &str) -> Result<PathBuf, YamPdfError> {
    ensure_engine_with_source(policy).map(|engine| engine.path)
}

/// Where the engine that will be RUN comes from, and whether that engine is
/// PROVEN.
///
/// The operator overrides (YAMPDF_ENGINE / YAMPDF_CHROME) are an explicit
/// approval: the operator chose that binary, so it is used as it is. Every
/// other path is the managed cache, whose binary is verified against the
/// activation record BEFORE it is handed over.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EngineSource {
    /// The operator named this binary: an explicit approval, not verified.
    OperatorOverride,
    /// The managed cache, verified against the activation record and the pin.
    VerifiedCache,
}

/// An engine the renderer MAY run.
///
/// The fields are PRIVATE: only the engine service can build one, and it
/// builds one only after the trust boundary has been applied. A bare path
/// cannot become an approved engine by accident, so the planner and the
/// renderer can never be handed an unverified binary — the hole the worker
/// had when it resolved the engine itself and passed the path along.
#[derive(Debug, Clone)]
pub struct ApprovedEngine {
    path: PathBuf,
    source: EngineSource,
}

impl ApprovedEngine {
    /// The binary to run.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Where this engine came from.
    pub fn source(&self) -> EngineSource {
        self.source
    }

    /// An engine the CALLER approved explicitly (the C ABI's chrome path).
    ///
    /// The caller of the ABI named this binary, which is the same kind of
    /// explicit approval the operator's environment variables are. It is
    /// named apart from the verified path so the difference stays visible.
    pub fn explicitly_approved(path: PathBuf) -> Self {
        Self { path, source: EngineSource::OperatorOverride }
    }
}

/// The engine the WORKER may run, and what it knows about it.
///
/// The worker is the PUBLIC entry point of the library: the TypeScript, the
/// Python and the PHP bindings all reach the engine through it. It used to
/// resolve the engine with `resolve_engine()` — which returns a PATH without
/// comparing any digest — and hand that path to the planner as an OVERRIDE,
/// and the renderer treats an override as an explicit approval. The managed
/// cache therefore reached the renderer UNVERIFIED through the worker.
///
/// The states are separate on purpose: an operation that does not need an
/// engine (a save, a merge, an inspection) must still work when the engine
/// is missing OR cannot be proven, while an operation that DOES need one
/// must refuse it with the stable diagnostic.
#[derive(Debug, Clone)]
pub enum WorkerEngine {
    /// No engine is installed: the render operations are refused.
    Missing,
    /// An engine that may run: the operator's explicit approval, or the
    /// managed cache verified against its activation record.
    Ready(ApprovedEngine),
    /// An engine is installed but cannot be proven: the render operations
    /// are refused with this diagnostic, and the binary never runs.
    Unproven(YamPdfError),
}

/// The engine the WORKER may run, and where it came from.
pub fn worker_engine() -> WorkerEngine {
    worker_engine_controlled(engine_manager_service::provisioning_deadline(), &AtomicBool::new(false))
}

fn worker_engine_controlled(deadline: Instant, cancel: &AtomicBool) -> WorkerEngine {
    // An explicit operator override stays an explicit approval: the
    // operator chose that binary.
    for var in ["YAMPDF_ENGINE", "YAMPDF_CHROME"] {
        if let Some(env) = std::env::var_os(var) {
            let p = PathBuf::from(env);
            return if p.exists() {
                WorkerEngine::Ready(ApprovedEngine::explicitly_approved(p))
            } else {
                WorkerEngine::Unproven(YamPdfError::new(
                    ENGINE_UNAVAILABLE,
                    "render",
                    format!("{var} points at a path that does not exist: {}", p.display()),
                ))
            };
        }
    }
    let Some(managed) = resolve_engine() else {
        return WorkerEngine::Missing;
    };
    // The managed cache is PROVEN before it is handed over: the activation
    // record must attest the pinned archive and version, and the binary's
    // digest must match the one recorded at activation.
    match engine_manager_service::verify_managed_engine_controlled(&managed, deadline, cancel) {
        Ok(()) => WorkerEngine::Ready(ApprovedEngine {
            path: managed,
            source: EngineSource::VerifiedCache,
        }),
        Err(e) => WorkerEngine::Unproven(YamPdfError::new(
            e.code,
            "render",
            format!("engine not verified: {}", e.message),
        )),
    }
}

/// Is an engine available AT ALL, verified or not?
///
/// This is NOT a trust decision: it answers only "is there a binary this
/// process could try to run", so a caller can tell "nothing is installed"
/// from "something is installed but cannot be trusted". The trust decision
/// belongs to `ensure_engine_with_source` and to the renderer.
pub fn engine_available() -> bool {
    resolve_engine().is_some()
}

/// The engine to run, with the provenance of that engine.
///
/// The MANAGED CACHE is verified before it is handed to the renderer: the
/// activation record must attest the pinned archive and version, and the
/// binary's digest must match the one recorded at activation. An
/// unverifiable managed engine is an ERROR, never a render with an unchecked
/// binary.
pub(crate) fn ensure_engine_with_source(policy: &str) -> Result<ApprovedEngine, YamPdfError> {
    let policy = match policy {
        "managed" => EnginePolicy::Managed,
        "offline" => EnginePolicy::Offline,
        _ => EnginePolicy::Pinned,
    };
    resolve_validated_engine(policy, engine_manager_service::provisioning_deadline(), &AtomicBool::new(false))
}

pub(crate) fn resolve_validated_engine(policy: EnginePolicy, deadline: Instant, cancel: &AtomicBool) -> Result<ApprovedEngine, YamPdfError> {
    let offline = offline_requested(policy == EnginePolicy::Offline, std::env::var("YAMPDF_OFFLINE").ok().as_deref());
    let managed = !offline && match policy {
        EnginePolicy::Managed => true,
        EnginePolicy::Omitted => !engine_manager_service::engine_cache_uses_legacy_home(&package_home()),
        _ => false,
    };
    let explicit = ["YAMPDF_ENGINE", "YAMPDF_CHROME"].iter().any(|name| std::env::var_os(name).is_some());
    let discovered = worker_engine_controlled(deadline, cancel);
    if managed && !explicit && !matches!(discovered, WorkerEngine::Ready(_)) {
        let path = engine_manager_service::ensure_pinned_engine_managed("managed", deadline, cancel)?;
        return Ok(ApprovedEngine { path, source: EngineSource::VerifiedCache });
    }
    match discovered {
        WorkerEngine::Ready(engine) => Ok(engine),
        WorkerEngine::Unproven(error) => Err(error),
        WorkerEngine::Missing => Err(YamPdfError::new(
            ENGINE_UNAVAILABLE,
            "render",
            "No Chromium engine is configured. Set YAMPDF_ENGINE to the absolute path of a compatible Chromium executable. See https://github.com/CartagoGit/yampdf/blob/main/docs/engine-management.md",
        )),
    }
}

/// The operator may opt into the sandbox helper installed by the system's
/// Chrome package. This never approves a different renderer executable.
pub(crate) fn system_chromium_sandbox(
    requested: bool,
    sandbox_disabled: bool,
) -> Result<Option<&'static Path>, YamPdfError> {
    if !requested {
        return Ok(None);
    }
    if sandbox_disabled {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE, "render", "YAMPDF_CHROMIUM_SYSTEM_SANDBOX requires browser sandboxing",
        ));
    }
    #[cfg(target_os = "linux")]
    {
        let path = Path::new("/opt/google/chrome/chrome-sandbox");
        validate_system_sandbox_path(path)?;
        Ok(Some(path))
    }
    #[cfg(not(target_os = "linux"))]
    Err(YamPdfError::new(
        ENGINE_UNAVAILABLE, "render", "YAMPDF_CHROMIUM_SYSTEM_SANDBOX requires Linux",
    ))
}

#[cfg(target_os = "linux")]
fn system_sandbox_file_is_trusted(uid: u32, gid: u32, mode: u32, is_file: bool) -> bool {
    is_file && uid == 0 && gid == 0 && mode & 0o7777 == 0o4755
}

#[cfg(target_os = "linux")]
fn validate_system_sandbox_path(path: &Path) -> Result<(), YamPdfError> {
    use std::{fs::symlink_metadata, os::unix::fs::MetadataExt};
    // Reject links and writable ancestry before admitting the fixed helper.
    let metadata_at = |entry: &Path| {
        symlink_metadata(entry).map_err(|error| {
            YamPdfError::new(
                ENGINE_UNAVAILABLE, "render",
                format!("Cannot inspect system Chrome sandbox path {}: {error}", entry.display()),
            )
        })
    };
    for parent in path.ancestors().skip(1) {
        let metadata = metadata_at(parent)?;
        if !metadata.is_dir() || metadata.uid() != 0 || metadata.mode() & 0o022 != 0 {
            return Err(YamPdfError::new(
                ENGINE_UNAVAILABLE, "render",
                format!(
                    "System Chrome sandbox path {} must be a root-owned directory without group or other write permission",
                    parent.display(),
                ),
            ));
        }
    }
    let metadata = metadata_at(path)?;
    if !system_sandbox_file_is_trusted(metadata.uid(), metadata.gid(), metadata.mode(), metadata.is_file()) {
        return Err(YamPdfError::new(
            ENGINE_UNAVAILABLE, "render",
            format!("System Chrome sandbox helper {} must be a regular root:root file with mode 4755", path.display()),
        ));
    }
    Ok(())
}

/// Sandbox exception identical to the TS session: container, root, or
/// explicit operator opt-in — never on a normal host user session.
pub fn no_sandbox() -> bool {
    Path::new("/.dockerenv").exists()
        || unsafe { libc_geteuid() } == 0
        || std::env::var("YAMPDF_NO_SANDBOX").as_deref() == Ok("1")
}

// Preserve the Linux root/container sandbox policy on every Linux target.
#[cfg(target_os = "linux")]
unsafe fn libc_geteuid() -> u32 {
    libc::geteuid()
}
#[cfg(not(target_os = "linux"))]
unsafe fn libc_geteuid() -> u32 { 1000 }

#[cfg(test)]
mod system_sandbox_tests {
    use super::system_chromium_sandbox;
    use crate::contract::errors_constant::ENGINE_UNAVAILABLE;

    #[test]
    fn system_sandbox_is_opt_in_and_refuses_a_disabled_browser_sandbox() {
        assert_eq!(system_chromium_sandbox(false, false).unwrap(), None);
        assert_eq!(system_chromium_sandbox(false, true).unwrap(), None);
        let failure = system_chromium_sandbox(true, true).unwrap_err();
        assert_eq!(failure.code, ENGINE_UNAVAILABLE);
        assert!(failure.message.contains("requires browser sandboxing"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn system_sandbox_rejects_non_system_or_non_executable_helpers() {
        use super::{system_sandbox_file_is_trusted, validate_system_sandbox_path};
        use std::path::Path;
        assert!(system_sandbox_file_is_trusted(0, 0, 0o104755, true));
        for (uid, gid, mode, regular) in [
            (1000, 0, 0o4755, true),
            (0, 1000, 0o4755, true),
            (0, 0, 0o4775, true),
            (0, 0, 0o0755, true),
            (0, 0, 0o4755, false),
        ] {
            assert!(!system_sandbox_file_is_trusted(uid, gid, mode, regular));
        }
        let failure = validate_system_sandbox_path(Path::new("/proc/self/exe")).unwrap_err();
        assert_eq!(failure.code, ENGINE_UNAVAILABLE);
        assert!(failure.message.contains("/proc/self must be a root-owned directory"));
    }

    #[cfg(not(target_os = "linux"))]
    #[test]
    fn system_sandbox_refuses_non_linux_platforms() {
        let failure = system_chromium_sandbox(true, false).unwrap_err();
        assert_eq!(failure.code, ENGINE_UNAVAILABLE);
        assert!(failure.message.contains("requires Linux"));
    }
}

#[cfg(test)]
mod package_home_tests {
    use super::package_home_from;
    use std::fs;

    fn temp_root(label: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!("yampdf-package-home-{label}-{}", std::process::id()))
    }

    #[test]
    fn source_checkout_uses_repository_root_for_cache_and_toolbox() {
        let root = temp_root("checkout");
        let crate_dir = root.join("product/yampdf/core");
        fs::create_dir_all(&crate_dir).unwrap();
        fs::write(root.join(".git"), "gitdir: .git/worktrees/test\n").unwrap();

        assert_eq!(package_home_from(crate_dir.clone()), root);

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn extracted_archive_keeps_its_package_root() {
        let root = temp_root("archive");
        let crate_dir = root.join("core");
        fs::create_dir_all(&crate_dir).unwrap();

        assert_eq!(package_home_from(crate_dir), root.clone());

        fs::remove_dir_all(root).unwrap();
    }
}
