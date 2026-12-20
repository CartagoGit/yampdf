//! Native lock lifecycle across independently opened process handles.

use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::thread;
use std::time::{Duration, Instant};
use yampdf::io::process_guard::TempDir;

#[path = "../src/engine/provision_lock_service.rs"]
mod provision_lock_service;

const CHILD_ROOT: &str = "YAMPDF_PROVISION_LOCK_TEST_CHILD";

#[test]
fn provision_lock_child() {
    let Some(root) = std::env::var_os(CHILD_ROOT).map(PathBuf::from) else {
        return;
    };
    let _lock = provision_lock_service::acquire(&root, Duration::ZERO).unwrap();
    fs::write(root.join("child-ready"), b"ready").unwrap();
    loop {
        thread::park();
    }
}

#[test]
fn cancellation_during_lock_wait_does_not_remove_the_current_owners_marker() {
    use std::sync::atomic::{AtomicBool, Ordering};
    let temp = TempDir::create(&std::env::temp_dir(), "engine-lock-cancel-").unwrap();
    let root = temp.path();
    let owner = provision_lock_service::acquire(root, Duration::ZERO).unwrap();
    let cancel = AtomicBool::new(false);
    let started = Instant::now();
    thread::scope(|scope| {
        scope.spawn(|| { thread::sleep(Duration::from_millis(30)); cancel.store(true, Ordering::Release); });
        let error = provision_lock_service::acquire_controlled(root, Duration::from_secs(2), Some(&cancel)).err().unwrap();
        assert_eq!(error.kind(), ErrorKind::Interrupted);
    });
    assert!(started.elapsed() < Duration::from_secs(1));
    assert!(provision_lock_service::legacy_marker(root).is_dir());
    drop(owner);
    assert!(!provision_lock_service::legacy_marker(root).exists());
}

struct TestProcess(Child);

impl Drop for TestProcess {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
fn a_crashed_owner_releases_the_kernel_lock_without_leaving_a_stale_gate() {
    let temp = TempDir::create(&std::env::temp_dir(), "yampdf-provision-lock").unwrap();
    let root = temp.path();
    let mut child = TestProcess(
        Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "provision_lock_child", "--nocapture"])
            .env(CHILD_ROOT, root)
            .spawn()
            .unwrap(),
    );
    let deadline = Instant::now() + Duration::from_secs(10);
    while !root.join("child-ready").is_file() {
        assert!(Instant::now() < deadline, "child never acquired the lock");
        assert!(child.0.try_wait().unwrap().is_none(), "child exited early");
        thread::sleep(Duration::from_millis(20));
    }

    let marker = provision_lock_service::legacy_marker(root);
    assert!(marker.is_dir());
    let timeout = Duration::from_millis(150);
    let started = Instant::now();
    let error = provision_lock_service::acquire(root, timeout).err().unwrap();
    assert_eq!(error.kind(), ErrorKind::TimedOut);
    assert!(started.elapsed() >= timeout);
    assert!(started.elapsed() < Duration::from_secs(3));

    child.0.kill().unwrap();
    child.0.wait().unwrap();
    assert!(marker.is_dir(), "an abrupt exit leaves the legacy gate");
    let lock = provision_lock_service::acquire(root, Duration::from_secs(2)).unwrap();
    assert!(marker.is_dir(), "the recovered owner still excludes legacy workers");
    drop(lock);
    assert!(!marker.exists());
    assert!(root.join(".provision.lock").is_file(), "the kernel lock file persists");
}

#[test]
fn preserves_legacy_pid_files_and_unrecognized_directories() {
    let temp = TempDir::create(&std::env::temp_dir(), "yampdf-provision-legacy").unwrap();
    let root = temp.path();
    let marker = provision_lock_service::legacy_marker(root);
    fs::write(&marker, b"4242").unwrap();
    let error = provision_lock_service::acquire(root, Duration::ZERO).err().unwrap();
    assert_eq!(error.kind(), ErrorKind::TimedOut);
    assert!(error.to_string().contains("legacy provisioning marker"));
    assert_eq!(fs::read(&marker).unwrap(), b"4242");

    fs::remove_file(&marker).unwrap();
    fs::create_dir(&marker).unwrap();
    let unrelated = marker.join("unrelated");
    fs::write(&unrelated, b"keep").unwrap();
    assert!(provision_lock_service::acquire(root, Duration::ZERO).is_err());
    assert_eq!(fs::read(&unrelated).unwrap(), b"keep");
}
