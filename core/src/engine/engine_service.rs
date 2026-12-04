//! Engine discovery + provisioning check — Rust mirror of
//! pinned policy and package-home layout.
//! NEVER a PATH search, NEVER a download inside the core: the manager
//! provisions explicitly (S7); the core resolves or fails honestly.

use std::path::{Path, PathBuf};

use crate::contract::errors_constant::{YamPdfError, ENGINE_UNAVAILABLE};

const ENGINE_REL: &str = ".cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell";

/// Package/repo home: YAMPDF_HOME env, else walk up from the current exe/dir
/// looking for a directory that contains core/ (repo or extracted package).
pub fn package_home() -> PathBuf {
    if let Ok(env) = std::env::var("YAMPDF_HOME") {
        let p = PathBuf::from(&env);
        if p.join("core").exists() { return p; }
    }
    // Tests/tools run from the repo root or a worktree; CARGO_MANIFEST_DIR is
    // core/ inside it. Fall back to cwd walk-up.
    let mut dir = std::env::var("CARGO_MANIFEST_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default());
    for _ in 0..10 {
        if dir.join("core").exists() { return dir; }
        if !dir.pop() { break; }
    }
    std::env::current_dir().unwrap_or_default()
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
        if let Ok(env) = std::env::var(var) {
            let p = PathBuf::from(env);
            return if p.exists() { Some(p) } else { None };
        }
    }
    let home = package_home();
    let local = home.join(ENGINE_REL);
    if local.exists() { return Some(local); }
    let packaged = home.join("engine/chrome-headless-shell");
    if packaged.exists() { return Some(packaged); }
    let mut dir: &Path = &home;
    for _ in 0..8 {
        let Some(parent) = dir.parent() else { break };
        if parent == dir { break; }
        dir = parent;
        let candidate = dir.join(ENGINE_REL);
        if candidate.exists() { return Some(candidate); }
    }
    None
}

/// Resolve or fail with the stable code (pinned/offline never download).
pub fn ensure_engine(policy: &str) -> Result<PathBuf, YamPdfError> {
    ensure_engine_with_source(policy).map(|(path, _)| path)
}

/// Where the engine that will be RUN comes from, and whether that engine is
/// PROVEN.
///
/// The operator overrides (YAMPDF_ENGINE / YAMPDF_CHROME) are an explicit
/// approval: the operator chose that binary, so it is used as it is. Every
/// other path is the managed cache, whose binary is verified against the
/// activation record BEFORE it is handed over.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum EngineSource {
    /// The operator named this binary: an explicit approval, not verified.
    OperatorOverride,
    /// The managed cache, verified against the activation record and the pin.
    VerifiedCache,
}

/// The engine to run, with the provenance of that engine.
///
/// The MANAGED CACHE is verified before it is handed to the renderer: the
/// activation record must attest the pinned archive and version, and the
/// binary's digest must match the one recorded at activation. An
/// unverifiable managed engine is an ERROR, never a render with an unchecked
/// binary.
pub(crate) fn ensure_engine_with_source(policy: &str) -> Result<(PathBuf, EngineSource), YamPdfError> {
    // An explicit operator override stays an explicit approval.
    for var in ["YAMPDF_ENGINE", "YAMPDF_CHROME"] {
        if let Ok(env) = std::env::var(var) {
            let p = PathBuf::from(env);
            if !p.exists() {
                return Err(YamPdfError::new(
                    ENGINE_UNAVAILABLE,
                    "render",
                    format!("{var} points at a path that does not exist: {}", p.display()),
                ));
            }
            return Ok((p, EngineSource::OperatorOverride));
        }
    }
    let managed = resolve_engine().ok_or_else(|| {
        YamPdfError::new(
            ENGINE_UNAVAILABLE,
            "render",
            format!(
                "engine not provisioned (policy={policy}); run tools/scripts/engine/fetch-engine.script.ts or set YAMPDF_ENGINE"
            ),
        )
    })?;
    crate::engine::engine_manager_service::verify_managed_engine(&managed).map_err(|e| {
        YamPdfError::new(
            e.code,
            "render",
            format!("engine not verified (policy={policy}): {}", e.message),
        )
    })?;
    Ok((managed, EngineSource::VerifiedCache))
}

/// Sandbox exception identical to the TS session: container, root, or
/// explicit operator opt-in — never on a normal host user session.
pub fn no_sandbox() -> bool {
    Path::new("/.dockerenv").exists()
        || unsafe { libc_geteuid() } == 0
        || std::env::var("YAMPDF_NO_SANDBOX").as_deref() == Ok("1")
}

// Minimal geteuid without a libc dependency (Linux x64 syscall 107).
#[cfg(target_os = "linux")]
unsafe fn libc_geteuid() -> u32 {
    let uid: u64;
    std::arch::asm!("syscall", inlateout("rax") 107u64 => uid, lateout("rcx") _, lateout("r11") _, options(nostack));
    uid as u32
}
#[cfg(not(target_os = "linux"))]
unsafe fn libc_geteuid() -> u32 { 1000 }