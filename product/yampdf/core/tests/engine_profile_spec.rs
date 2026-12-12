//! The engine's profile directory is owned before the engine is started.
//!
//! The profile directory is created BEFORE the engine is spawned: the
//! directory exists before anybody owns it. When the spawn fails, the old
//! code returned the error and left the directory on disk forever. The
//! guard that owns the directory is made FIRST, so the directory is owned
//! from the moment it exists.
//!
//! The tests point TMPDIR at a private directory, so the profile the
//! session creates is the only one the test can see.
//!
//! cargo test --release --test engine_profile_spec -- --test-threads=1

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use yampdf::io::process_guard::TempDir;

/// The tests change TMPDIR to watch the profile of the session they
/// start: they must not run at the same time.
static TMP_LOCK: Mutex<()> = Mutex::new(());

/// The profile directories the engine sessions own.
fn session_profiles(base: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let Ok(entries) = std::fs::read_dir(base) else { return found };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with("yampdf-rs-session-") {
            found.push(entry.path());
        }
    }
    found
}

/// A file that EXISTS but cannot be run: the spawn of it fails, which is
/// the moment the profile directory was left behind.
fn unrunnable_engine(dir: &Path) -> PathBuf {
    let path = dir.join("not-an-engine");
    std::fs::write(&path, "this is not a program").expect("the file must be writable");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = std::fs::metadata(&path).expect("the file must exist").permissions();
        // No execute bit: the spawn is refused.
        perms.set_mode(0o644);
        std::fs::set_permissions(&path, perms).expect("the permissions must be settable");
    }
    path
}

/// A program that RUNS and is not an engine: it starts, it says nothing,
/// and it waits. The spawn succeeds and the handshake fails.
fn silent_engine(dir: &Path) -> PathBuf {
    let path = dir.join("silent-engine");
    std::fs::write(
        &path,
        "#!/bin/sh\nfor arg in \"$@\"; do\n  case \"$arg\" in\n    --user-data-dir=*) ls -ld \"${arg#*=}\" > \"$0.profile\";;\n  esac\ndone\necho $$ > \"$0.pid\"\nexec sleep 30\n",
    )
        .expect("the script must be writable");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = std::fs::metadata(&path).expect("the file must exist").permissions();
        perms.set_mode(0o755);
        std::fs::set_permissions(&path, perms).expect("the permissions must be settable");
    }
    path
}

/// A private temporary root: the session's profile is created inside it
/// and nothing else can be confused with it.
fn private_tmp(tag: &str) -> TempDir {
    TempDir::create(&std::env::temp_dir(), &format!("yampdf-profile-spec-{tag}-")).unwrap()
}

/// Point the temporary root at the private one, and give it back.
fn private_tmpdir(base: &Path) -> Option<std::ffi::OsString> {
    let previous = std::env::var_os("TMPDIR");
    std::env::set_var("TMPDIR", base);
    previous
}

fn restore_tmpdir(previous: Option<std::ffi::OsString>) {
    match previous {
        Some(value) => std::env::set_var("TMPDIR", value),
        None => std::env::remove_var("TMPDIR"),
    }
}

#[test]
fn a_spawn_that_fails_leaves_no_profile_directory_behind() {
    let _lock = TMP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let base = private_tmp("spawn");
    let previous = private_tmpdir(base.path());
    let fake = unrunnable_engine(base.path());
    let engine = yampdf::engine_service::ApprovedEngine::explicitly_approved(fake);
    let result = yampdf::render::render_service::RenderSession::start(Some(&engine), 1_000);
    restore_tmpdir(previous);

    let err = match result {
        Ok(_) => panic!("the spawn must fail"),
        Err(e) => e,
    };
    assert_eq!(
        err.code, "ENGINE_UNAVAILABLE",
        "the refusal must carry the stable code: {err:?}"
    );

    // The profile the session created is gone with it: the guard owned the
    // directory BEFORE the spawn.
    let leaked = session_profiles(base.path());
    assert!(
        leaked.is_empty(),
        "a spawn that fails must leave no profile directory behind: {leaked:?}"
    );
}

#[test]
fn a_startup_that_fails_after_the_spawn_leaves_no_profile_and_no_engine() {
    let _lock = TMP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let base = private_tmp("startup");
    let previous = private_tmpdir(base.path());
    let fake = silent_engine(base.path());
    let engine = yampdf::engine_service::ApprovedEngine::explicitly_approved(fake);
    let result = yampdf::render::render_service::RenderSession::start(Some(&engine), 1_000);
    restore_tmpdir(previous);

    let err = match result {
        Ok(_) => panic!("the startup must fail"),
        Err(e) => e,
    };
    assert_eq!(
        err.code, "RENDER_TIMEOUT",
        "the handshake that never comes is a timeout: {err:?}"
    );

    let leaked = session_profiles(base.path());
    assert!(
        leaked.is_empty(),
        "a startup that fails must leave no profile directory behind: {leaked:?}"
    );

    #[cfg(unix)]
    {
        let mode = std::fs::read_to_string(base.path().join("silent-engine.profile")).unwrap();
        assert!(mode.starts_with("drwx------"), "profile at startup: {mode}");
    }

    // The engine that was started is gone too: it is not an orphan.
    let pid_file = base.path().join("silent-engine.pid");
    let pid = std::fs::read_to_string(&pid_file)
        .ok()
        .and_then(|text| text.trim().parse::<u32>().ok());
    if let Some(pid) = pid {
        let alive = Path::new("/proc").join(pid.to_string()).exists();
        assert!(!alive, "the engine must not be left running: pid {pid}");
    }
}

#[test]
#[cfg(unix)]
fn a_failed_render_cleans_the_stage_without_touching_caller_assets() {
    use yampdf::{execute, PlannerOptions};

    let _lock = TMP_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let base = TempDir::create(&std::env::temp_dir(), "yampdf-planner-failure-spec-").unwrap();
    let caller = TempDir::create(&std::env::temp_dir(), "yampdf-planner-caller-spec-").unwrap();
    let asset = caller.path().join("entry.html");
    std::fs::write(&asset, "<body>Caller content</body>").unwrap();
    let fake = unrunnable_engine(base.path());
    let options = PlannerOptions {
        chrome: Some(yampdf::ApprovedEngine::explicitly_approved(fake.clone())),
        ..PlannerOptions::default()
    };
    let input = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": "entry.html",
        "baseDir": caller.path(),
    });

    let previous = private_tmpdir(base.path());
    let result = execute(&input, &options);
    let evidence = yampdf::planner_service::execute_with_image_evidence(&input, &options);
    restore_tmpdir(previous);

    assert_eq!(result.unwrap_err().code, "ENGINE_UNAVAILABLE");
    assert_eq!(evidence.unwrap_err().code, "ENGINE_UNAVAILABLE");
    let entries: Vec<_> = std::fs::read_dir(base.path()).unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    assert_eq!(entries, [fake]);
    assert_eq!(std::fs::read_to_string(asset).unwrap(), "<body>Caller content</body>");
}
