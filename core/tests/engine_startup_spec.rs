//! A failed startup leaves NO engine and NO profile behind.
//!
//! Dropping a `Child` does not kill it: the process keeps running. The
//! startup used to return its error on three paths — the CDP URL is
//! unreadable, the connection is refused, the handshake fails — and leave
//! the engine running and its profile on disk.
//!
//! The failure under test is provoked with a fake engine: a binary named
//! like the engine that starts and then never answers, so the DevTools
//! URL never arrives and the startup gives up.
//!
//! cargo test --release --test engine_startup_spec -- --test-threads=1
use std::path::{Path, PathBuf};

/// The PIDs whose EXECUTABLE is the engine.
fn pids_of_the_engine() -> Vec<u32> {
    let mut found = Vec::new();
    let Ok(entries) = std::fs::read_dir("/proc") else { return found };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        if !name.chars().all(|c| c.is_ascii_digit()) { continue; }
        let exe = PathBuf::from("/proc").join(name).join("exe");
        let Ok(target) = std::fs::read_link(&exe) else { continue };
        if target.to_string_lossy().contains("chrome-headless-shell") {
            if let Ok(pid) = name.parse::<u32>() {
                found.push(pid);
            }
        }
    }
    found
}

/// The PIDs whose COMMAND LINE names the fake engine.
///
/// A fake engine is a script, so the process that runs it is the
/// interpreter: its EXECUTABLE is the interpreter, not the fake. The
/// command line is what names the fake, and it is what tells us that the
/// engine the renderer spawned is still running.
fn pids_naming_the_fake(fake: &Path) -> Vec<u32> {
    let mut found = Vec::new();
    let Ok(entries) = std::fs::read_dir("/proc") else { return found };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        if !name.chars().all(|c| c.is_ascii_digit()) { continue; }
        let cmdline = PathBuf::from("/proc").join(name).join("cmdline");
        let Ok(raw) = std::fs::read(&cmdline) else { continue };
        if raw
            .split(|b| *b == 0)
            .any(|part| part == fake.as_os_str().as_encoded_bytes())
        {
            if let Ok(pid) = name.parse::<u32>() {
                found.push(pid);
            }
        }
    }
    found
}

/// The session directories the renderer leaves behind.
fn session_profiles() -> Vec<PathBuf> {
    let mut found = Vec::new();
    for root in ["/tmp", &std::env::temp_dir().to_string_lossy()] {
        let dir = PathBuf::from(root);
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.starts_with("yampdf-rs-session-") {
                found.push(entry.path());
            }
        }
    }
    found.sort();
    found.dedup();
    found
}

/// A fake engine: it starts, it ignores every argument, and it never
/// prints the DevTools URL.
fn a_fake_engine(dir: &Path) -> PathBuf {
    let bin = dir.join("chrome-headless-shell");
    std::fs::write(&bin, "#!/bin/sh\nsleep 120\n").expect("the fake must be written");
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = std::fs::metadata(&bin).expect("the metadata must be read").permissions();
        perms.set_mode(0o755);
        std::fs::set_permissions(&bin, perms).expect("the permissions must be set");
    }
    bin
}

#[test]
fn a_failed_startup_leaves_no_engine_and_no_profile() {
    let dir = std::env::temp_dir().join(format!("yampdf-startup-spec-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the temp dir must exist");
    let fake = a_fake_engine(&dir);
    let engine = yampdf::engine_service::ApprovedEngine::explicitly_approved(fake.clone());

    let engines_before = pids_of_the_engine();
    let profiles_before = session_profiles();

    // The startup fails: the engine starts and never says anything.
    let err = yampdf::render::render_service::RenderSession::start(Some(&engine), 1000)
        .err()
        .expect("the startup must fail: the engine never announced its DevTools URL");
    assert_eq!(
        err.code, "RENDER_TIMEOUT",
        "the failure must be the deadline, not a crash: {}",
        err.message
    );

    // The engine that was spawned must be gone, and its profile gone too.
    // The kill is asynchronous, so the check waits for it.
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    loop {
        let mut leaked_engines = pids_of_the_engine()
            .into_iter()
            .filter(|pid| !engines_before.contains(pid))
            .collect::<Vec<u32>>();
        leaked_engines.extend(
            pids_naming_the_fake(&fake)
                .into_iter()
                .filter(|pid| !engines_before.contains(pid)),
        );
        let leaked_profiles: Vec<PathBuf> = session_profiles()
            .into_iter()
            .filter(|p| !profiles_before.contains(p))
            .collect();
        if leaked_engines.is_empty() && leaked_profiles.is_empty() {
            break;
        }
        if std::time::Instant::now() > deadline {
            panic!(
                "a failed startup left {} engine process(es) ({leaked_engines:?}) and {} profile(s) ({leaked_profiles:?}) behind",
                leaked_engines.len(),
                leaked_profiles.len()
            );
        }
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
    let _ = std::fs::remove_dir_all(&dir);
}
