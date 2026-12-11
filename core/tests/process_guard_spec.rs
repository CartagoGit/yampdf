//! Nothing is left behind: a process tree and a temporary directory are owned.
//!
//! The negative proof of the OLD code: the compiler was killed but its
//! DESCENDANTS (docker, the compiler itself) survived it, and a stylesheet
//! that could not be read left its staging directory behind — the directory
//! was created before the read that failed, and nobody owned it.
//!
//! cargo test --release --test process_guard_spec -- --test-threads=1

use std::path::Path;
use std::process::Stdio;
use std::time::{Duration, Instant};

use yampdf::contract::job_contract::StyleSpec;
use yampdf::io::process_guard::{ProcessGuard, TempDir};
use yampdf::styles::styles_service::compile_style;

/// The number of staging directories the styles service owns.
fn staging_dirs() -> usize {
    let base = yampdf::engine::engine_service::package_home().join(".cache/yampdf/styles");
    std::fs::read_dir(base)
        .map(|entries| entries.flatten().count())
        .unwrap_or(0)
}

/// A script that starts a DESCENDANT and names it: the descendant is what
/// outlived the kill of its parent.
fn descendant_script(dir: &Path, marker: &Path) -> String {
    let script = format!("#!/bin/sh\nsleep 60 &\necho $! > {}\nsleep 60\n", marker.display());
    let path = dir.join("with-child.sh");
    std::fs::write(&path, &script).expect("the script must be writable");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = std::fs::metadata(&path).expect("the script must exist").permissions();
        perms.set_mode(0o755);
        std::fs::set_permissions(&path, perms).expect("the permissions must be settable");
    }
    path.display().to_string()
}

/// Is the process ALIVE? A zombie is not: the kernel reaped it and only
/// the entry lingers, so a zombie that is a leftover of a killed tree is
/// dead — counting it as alive would hide the very leak the proof hunts.
fn alive(pid: u32) -> bool {
    let path = format!("/proc/{pid}");
    if !Path::new(&path).exists() {
        return false;
    }
    // The state is the third field of /proc/<pid>/stat, after the comm
    // (which may itself contain spaces and parentheses).
    // The STATE lives in the 'stat' FILE: /proc/<pid> itself is a
    // directory, and reading it as a file fails.
    let stat = match std::fs::read_to_string(format!("{path}/stat")) {
        Ok(s) => s,
        Err(_) => return false,
    };
    let state = stat
        .rsplit_once(") ")
        .and_then(|(_, rest)| rest.chars().next())
        .unwrap_or('?');
    state != 'Z'
}

/// Wait until the marker names a pid.
fn wait_for_pid(marker: &Path) -> u32 {
    for _ in 0..200 {
        if let Ok(text) = std::fs::read_to_string(marker) {
            if let Ok(pid) = text.trim().parse::<u32>() {
                if pid > 0 {
                    return pid;
                }
            }
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    0
}

#[test]
fn the_compilers_descendants_die_with_it() {
    let dir = std::env::temp_dir().join(format!("yampdf-pg-desc-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the directory must be creatable");
    let marker = dir.join("descendant.pid");
    // The marker is cleaned: a pid left by an earlier run is dead, and the
    // proof would then hunt a process that was never started.
    let _ = std::fs::remove_file(&marker);
    let script = descendant_script(&dir, &marker);

    // The compiler that never answers, but that HAS a descendant.
    let mut guard = ProcessGuard::start("sh", &[script], Stdio::null()).expect("the child must start");
    let pid = wait_for_pid(&marker);
    assert!(pid > 0, "the descendant must be named");
    assert!(alive(pid), "the descendant must be alive before the group dies");

    // The deadline passes: the whole group must go.
    guard.kill_group();

    let mut gone = false;
    for _ in 0..200 {
        if !alive(pid) {
            gone = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(gone, "the descendant must die with the group (pid {pid})");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn a_compiler_refused_at_its_deadline_leaves_no_descendant() {
    // The same through the styles service: a compiler that starts a child
    // and never answers is refused at its deadline, and the child is gone.
    let dir = std::env::temp_dir().join(format!("yampdf-pg-service-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the directory must be creatable");
    let marker = dir.join("descendant.pid");
    // The marker is cleaned: a pid left by an earlier run is dead, and the
    // proof would then hunt a process that was never started.
    let _ = std::fs::remove_file(&marker);
    let script = descendant_script(&dir, &marker);
    let sheet = dir.join("style.scss");
    std::fs::write(&sheet, "$c: red;\n").expect("the stylesheet must be writable");

    // The compiler IS the script: it ignores the arguments it is given and
    // never answers, so only the deadline can end it.
    std::env::set_var("YAMPDF_SASS_COMPILER", &script);
    std::env::set_var("YAMPDF_SASS_TIMEOUT_MS", "600");
    let err = compile_style(
        &StyleSpec { kind: "scss".into(), content: None, file: Some(sheet.display().to_string()) },
        Some(dir.to_str().unwrap()),
    )
    .expect_err("a compiler that never answers must be refused");
    std::env::remove_var("YAMPDF_SASS_COMPILER");
    std::env::remove_var("YAMPDF_SASS_TIMEOUT_MS");

    assert_eq!(err.code, "COMPILE_FAILED", "the refusal must carry the stable code");
    let pid = wait_for_pid(&marker);
    assert!(pid > 0, "the descendant must have been started");
    let mut gone = false;
    for _ in 0..200 {
        if !alive(pid) {
            gone = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(gone, "the descendant must die with the compiler (pid {pid})");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn a_stylesheet_that_cannot_be_read_leaves_no_directory_behind() {
    let dir = std::env::temp_dir().join(format!("yampdf-pg-staging-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the directory must be creatable");
    // A DIRECTORY in place of the stylesheet: the read fails AFTER the
    // staging directory was created.
    std::fs::create_dir(dir.join("style.scss")).expect("the directory must be creatable");

    let before = staging_dirs();
    let err = compile_style(
        &StyleSpec { kind: "scss".into(), content: None, file: Some("style.scss".into()) },
        Some(dir.to_str().unwrap()),
    )
    .expect_err("a directory in place of a stylesheet cannot be read");
    assert_eq!(err.code, "COMPILE_FAILED", "the refusal must carry the stable code");

    // The staging directory is owned: the failure left NOTHING behind.
    let after = staging_dirs();
    assert_eq!(after, before, "a refused stylesheet must leave no staging directory behind ({before} -> {after})");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn a_temporary_directory_is_removed_with_its_scope() {
    let base = std::env::temp_dir().join(format!("yampdf-pg-temp-{}", std::process::id()));
    std::fs::create_dir_all(&base).expect("the base must be creatable");
    let path = {
        let guard = TempDir::create(&base, "scope-").expect("the directory must be creatable");
        let p = guard.path().to_path_buf();
        assert!(p.exists(), "the directory must exist while it is owned");
        p
    };
    assert!(!path.exists(), "the directory must be gone when its scope ends");
    let _ = std::fs::remove_dir_all(&base);
}

#[test]
fn a_process_that_answers_is_reaped() {
    // The guard does not kill a process that already answered: the status
    // is the one the process reported.
    let mut guard = ProcessGuard::start("sh", &["-c".into(), "exit 0".into()], Stdio::null())
        .expect("the child must start");
    let deadline = Instant::now() + Duration::from_secs(10);
    let status = guard.wait_until(deadline).expect("the process must answer before the deadline");
    assert!(status.success(), "the process must report its own success");
}
