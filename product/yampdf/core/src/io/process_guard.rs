//! The guards that own what the core starts: a PROCESS TREE and a
//! TEMPORARY DIRECTORY.
//!
//! Both are the same discipline: whoever creates something owns it, and the
//! owner releases it whatever happened in between. The two leaks this module
//! closes are both the same mistake — the thing was created, and then the
//! step that could fail did fail, and the owner was never told:
//!
//! * The compiler was started, and killing the process that was started did
//!   not stop its DESCENDANTS (docker, the compiler itself). The descendants
//!   hold the pipes open, so the threads that drain them can block forever.
//!   The compiler is therefore started in its OWN PROCESS GROUP, and the
//!   GROUP is killed: the whole tree goes with it.
//! * The staging directory was created BEFORE the read that can fail, so a
//!   stylesheet that could not be read left the directory behind. The
//!   directory is owned by a guard that removes it when the scope ends.

use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

#[cfg(unix)]
extern "C" {
    /// setpgid(0, 0): the caller becomes the leader of a NEW group.
    fn setpgid(pid: i32, pgid: i32) -> i32;
    /// kill(pid, sig): a negative pid signals the whole group.
    fn kill(pid: i32, sig: i32) -> i32;
}

/// A temporary directory that is removed when the guard is dropped.
///
/// The directory exists from the moment the guard is made: there is no
/// window in which it exists and nobody owns it.
pub struct TempDir {
    path: Option<PathBuf>,
}

impl TempDir {
    /// Create a directory named after `prefix` under `base`.
    pub fn create(base: &Path, prefix: &str) -> std::io::Result<Self> {
        std::fs::create_dir_all(base)?;
        for _ in 0..64 {
            let n = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos();
            let p = base.join(format!("{prefix}{n:x}"));
            if std::fs::create_dir(&p).is_ok() {
                return Ok(Self { path: Some(p) });
            }
        }
        Err(std::io::Error::other("cannot create a temporary directory"))
    }

    pub fn path(&self) -> &Path {
        self.path.as_deref().unwrap_or_else(|| Path::new(""))
    }

    /// Give the directory away: the caller takes the responsibility.
    pub fn release(mut self) -> PathBuf {
        self.path.take().unwrap_or_else(|| PathBuf::new())
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        if let Some(p) = self.path.take() {
            let _ = std::fs::remove_dir_all(p);
        }
    }
}

/// A process started in its OWN process group, with a deadline.
///
/// The whole tree dies with the guard: the group is signalled, not only the
/// process that was started, so a compiler that spawned docker does not
/// leave docker behind.
pub struct ProcessGuard {
    child: Option<Child>,
    group: Option<i32>,
}

impl ProcessGuard {
    /// Start `program` in its own process group.
    ///
    /// The child is its own group leader (`setpgid(0, 0)`), so signalling
    /// the group reaches every descendant it creates.
    pub fn start(program: &str, args: &[String], stdin: Stdio) -> std::io::Result<Self> {
        let mut cmd = Command::new(program);
        cmd.args(args)
            .stdin(stdin)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(unix)]
        // SAFETY: the closure runs between fork and exec; setpgid is
        // async-signal-safe.
        unsafe {
            use std::os::unix::process::CommandExt;
            cmd.pre_exec(|| {
                // Its own group: the group leader is the child itself.
                if libc_setpgid().is_err() { return Err(std::io::Error::last_os_error()); }
                Ok(())
            });
        }
        let mut child = cmd.spawn()?;
        let group = child.id() as i32;
        // The child MUST lead its own group, or the group kill would reach
        // the wrong processes (and none of the tree's).
        //
        // The spawn returns as soon as the FORK is done: the child has not
        // run its own setup yet, so the group is read too early. The guard
        // waits for the child to take its group — and accepts a child that
        // has already exited, because a process that is gone needs no group.
        #[cfg(unix)]
        {
            let deadline = Instant::now() + Duration::from_secs(5);
            loop {
                match process_group(child.id()) {
                    Some(actual) if actual == child.id() => break,
                    Some(actual) => {
                        if Instant::now() >= deadline {
                            let _ = child.kill();
                            let _ = child.wait();
                            return Err(std::io::Error::other(format!(
                                "the child did not get its own process group (pid {}, group {})",
                                child.id(),
                                actual
                            )));
                        }
                        std::thread::sleep(Duration::from_millis(2));
                    }
                    // The child is already gone: nothing left to own.
                    None => break,
                }
            }
        }
        Ok(Self { child: Some(child), group: Some(group) })
    }

    pub fn child_mut(&mut self) -> &mut Child {
        self.child.as_mut().expect("the guard holds the process")
    }

    /// Kill the whole group and reap the process.
    pub fn kill_group(&mut self) {
        if let Some(g) = self.group.take() {
            kill_process_group(g);
        }
        if let Some(c) = self.child.as_mut() {
            let _ = c.kill();
            let _ = c.wait();
        }
        self.child = None;
    }

    /// Wait for the process, but not past the deadline.
    ///
    /// `Some(status)` when it answered, `None` when the deadline passed —
    /// and the tree is killed either way.
    pub fn wait_until(&mut self, deadline: Instant) -> Option<std::process::ExitStatus> {
        loop {
            match self.child.as_mut()?.try_wait() {
                Ok(Some(status)) => {
                    self.child = None;
                    return Some(status);
                }
                Ok(None) => {}
                Err(_) => {
                    self.kill_group();
                    return None;
                }
            }
            if Instant::now() >= deadline {
                self.kill_group();
                return None;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }
}

impl Drop for ProcessGuard {
    fn drop(&mut self) {
        if self.child.is_some() { self.kill_group(); }
    }
}

/// Signal a whole process group (negative pid).
fn kill_process_group(group: i32) {
    #[cfg(unix)]
    unsafe {
        libc_kill(-group, sigkill());
    }
    #[cfg(not(unix))]
    let _ = group;
}

/// SIGKILL: the signal that cannot be caught, so the tree really dies.
#[cfg(unix)]
fn sigkill() -> i32 {
    9
}

#[cfg(unix)]
unsafe fn libc_setpgid() -> std::io::Result<()> {
    // The libc call, not a raw syscall: the number of a syscall is an
    // ABI detail that a wrong guess turns into a silent no-op (the call
    // succeeds and changes nothing), and the group is the difference
    // between killing a tree and killing one process.
    if setpgid(0, 0) == 0 { Ok(()) } else { Err(std::io::Error::last_os_error()) }
}

/// The process group a process belongs to (its own pid when it leads one).
#[cfg(unix)]
fn process_group(pid: u32) -> Option<u32> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    // pid (comm) state ppid pgrp session — the comm may hold spaces, so the
    // fields are counted after the LAST ')'. The rest starts at 'state':
    // state, ppid, pgrp, session.
    let rest = stat.rsplit_once(") ")?.1;
    let fields: Vec<&str> = rest.split_whitespace().collect();
    fields.get(2)?.parse().ok()
}

#[cfg(unix)]
unsafe fn libc_kill(pid: i32, sig: i32) -> i32 {
    kill(pid, sig)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_temp_dir_is_removed_when_its_scope_ends() {
        let base = std::env::temp_dir().join(format!("yampdf-guard-{}", std::process::id()));
        std::fs::create_dir_all(&base).expect("the base must be creatable");
        let path = {
            let guard = TempDir::create(&base, "scope-").expect("the dir must be creatable");
            let p = guard.path().to_path_buf();
            assert!(p.exists(), "the dir must exist while it is owned");
            p
        };
        assert!(!path.exists(), "the dir must be gone when its scope ends");
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn a_process_group_is_killed_with_its_descendants() {
        let marker = std::env::temp_dir().join(format!("yampdf-guard-child-{}", std::process::id()));
        let _ = std::fs::remove_file(&marker);
        // The child starts a descendant that would outlive its parent.
        let script = format!("#!/bin/sh\nsleep 30 &\necho $! > {}\nsleep 30\n", marker.display());
        let dir = std::env::temp_dir().join(format!("yampdf-guard-script-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("the dir must be creatable");
        let path = dir.join("child.sh");
        std::fs::write(&path, &script).expect("the script must be writable");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mut perms = std::fs::metadata(&path).expect("the script must exist").permissions();
            perms.set_mode(0o755);
            std::fs::set_permissions(&path, perms).expect("the permissions must be settable");
        }
        let mut guard = ProcessGuard::start("sh", &[path.display().to_string()], Stdio::null())
            .expect("the child must start");
        // Wait for the descendant to be named.
        let mut pid = 0u32;
        for _ in 0..100 {
            if let Ok(text) = std::fs::read_to_string(&marker) {
                if let Ok(parsed) = text.trim().parse::<u32>() { pid = parsed; break; }
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(pid > 0, "the descendant must be named");
        guard.kill_group();
        // The descendant must be gone: the group, not only the child.
        let mut gone = false;
        for _ in 0..100 {
            if !std::path::Path::new(&format!("/proc/{pid}")).exists() { gone = true; break; }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(gone, "the descendant must die with the group (pid {pid})");
        let _ = std::fs::remove_dir_all(&dir);
        let _ = std::fs::remove_file(&marker);
    }
}
