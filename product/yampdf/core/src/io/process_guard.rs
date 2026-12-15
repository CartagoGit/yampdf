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

use std::fs::{File, OpenOptions};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
#[cfg(unix)]
use std::os::fd::AsRawFd;
#[cfg(windows)]
use crate::io::windows_browser_service::{BrowserChild, VerifierPipe};
#[cfg(not(any(unix, windows)))]
use std::{sync::{atomic::{AtomicBool, Ordering}, Arc}, thread::JoinHandle};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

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
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        for attempt in 0..64 {
            let path = base.join(format!("{prefix}{}-{stamp:x}-{attempt:x}", std::process::id()));
            match Self::create_private_directory(&path) {
                Ok(()) => return Ok(Self { path: Some(path) }),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
                Err(error) => return Err(error),
            }
        }
        Err(io::Error::other("cannot allocate a unique temporary directory"))
    }

    pub(crate) fn create_private_directory(path: &Path) -> io::Result<()> {
        let mut directory = std::fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            directory.mode(0o700);
        }
        directory.create(path)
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

/// Create a new staged file without opening or changing an existing entry.
pub(crate) fn create_private_file(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.open(path)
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
        Self::start_command(cmd)
    }

    pub(crate) fn start_command(mut cmd: Command) -> io::Result<Self> {
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            cmd.process_group(0);
        }
        let child = cmd.spawn()?;
        let group = child.id() as i32;
        Ok(Self { child: Some(child), group: Some(group) })
    }

    pub fn child_mut(&mut self) -> &mut Child {
        self.child.as_mut().expect("the guard holds the process")
    }

    fn signal_group(&mut self) {
        if let Some(group) = self.group.take() {
            #[cfg(unix)]
            // SAFETY: this is the group created for the owned child.
            unsafe { libc::kill(-group, libc::SIGKILL); }
            #[cfg(not(unix))]
            let _ = group;
        }
    }

    /// Kill the group and reap the process without extending the caller's wait indefinitely.
    pub fn kill_group(&mut self) {
        if self.child.is_none() {
            return;
        }
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        if child_exited(self.child_mut().id()).err().is_some_and(|error| error.raw_os_error() == Some(libc::ECHILD)) {
            self.group = None;
        }
        self.signal_group();
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let deadline = Instant::now() + Duration::from_millis(50);
            while Instant::now() < deadline {
                match child.try_wait() {
                    Ok(Some(_)) | Err(_) => return,
                    Ok(None) => std::thread::sleep(Duration::from_millis(1)),
                }
            }
            // An uninterruptible child can be reaped later without holding the caller.
            let _ = std::thread::Builder::new().spawn(move || child.wait());
        }
    }

    pub(crate) fn try_finish(&mut self) -> io::Result<Option<std::process::ExitStatus>> {
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        match child_exited(self.child_mut().id()) {
            Ok(false) => return Ok(None),
            Ok(true) => self.signal_group(),
            Err(error) if error.kind() == io::ErrorKind::Interrupted => return Ok(None),
            // The public child handle can already have been reaped by its caller.
            Err(error) if error.raw_os_error() == Some(libc::ECHILD) => self.group = None,
            Err(error) => return Err(error),
        }
        let status = self.child_mut().try_wait()?;
        if status.is_some() {
            self.child = None;
            self.signal_group();
        }
        Ok(status)
    }

    /// Wait for an exit status, releasing the group on completion or deadline.
    pub fn wait_until(&mut self, deadline: Instant) -> Option<std::process::ExitStatus> {
        loop {
            self.child.as_ref()?;
            match self.try_finish() {
                Ok(Some(status)) => return Some(status),
                Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(2)),
                _ => {
                    self.kill_group();
                    return None;
                }
            }
        }
    }
}

impl Drop for ProcessGuard {
    fn drop(&mut self) {
        self.kill_group();
    }
}

#[cfg(any(target_os = "linux", target_os = "macos"))]
fn child_exited(pid: u32) -> io::Result<bool> {
    // Observe the exit before reaping, while the child's PID still belongs
    // to this group. Only the guard waits on its child during capture.
    let mut info = std::mem::MaybeUninit::<libc::siginfo_t>::zeroed();
    // SAFETY: waitid receives a valid output buffer and an owned child ID.
    let result = unsafe {
        libc::waitid(
            libc::P_PID, pid as libc::id_t, info.as_mut_ptr(),
            libc::WEXITED | libc::WNOHANG | libc::WNOWAIT,
        )
    };
    if result == -1 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the buffer started zeroed, and waitid writes the PID on exit.
    Ok(unsafe { info.assume_init().si_pid() } != 0)
}

pub(crate) struct CapturedOutput {
    pub(crate) status: std::process::ExitStatus,
    pub(crate) stdout: Vec<u8>,
    pub(crate) stderr: Vec<u8>,
}

pub(crate) fn run_captured(
    program: &str,
    args: &[String],
    timeout: Duration,
    output_limit: usize,
    diagnostic_limit: usize,
) -> io::Result<CapturedOutput> {
    let deadline = Instant::now() + timeout;
    #[cfg(not(windows))]
    let (mut child, mut stdout, mut stderr) = {
        let mut child = ProcessGuard::start(program, args, Stdio::null())?;
        let stdout = capture_pipe(child.child_mut().stdout.take(), output_limit);
        let stderr = capture_pipe(child.child_mut().stderr.take(), diagnostic_limit);
        (child, stdout, stderr)
    };
    #[cfg(windows)]
    let (mut child, mut stdout, mut stderr) = {
        let program = executable_path(program);
        let args = args.iter().map(std::ffi::OsStr::new).collect::<Vec<_>>();
        let mut child = BrowserChild::spawn(&program, &args, true)?;
        let stdout = capture_pipe(child.stdout.take(), output_limit);
        let stderr = capture_pipe(child.stderr.take(), diagnostic_limit);
        (child, stdout, stderr)
    };
    let status = loop {
        stdout.poll();
        stderr.poll();
        if stdout.overflowed() || stderr.overflowed() {
            return Err(io::Error::other("compiler output exceeded its byte limit"));
        }
        #[cfg(not(windows))]
        let status = child.try_finish()?;
        #[cfg(windows)]
        let status = child.try_wait()?;
        if let Some(status) = status {
            break status;
        }
        if Instant::now() >= deadline {
            return Err(io::Error::new(io::ErrorKind::TimedOut, "compiler timeout"));
        }
        std::thread::sleep(Duration::from_millis(2));
    };
    // Closing the Windows job ends any remaining descendants. On Unix
    // try_finish signals the owned group before it reaps the lead process.
    drop(child);
    let stdout = stdout.finish(Duration::from_millis(50));
    let stderr = stderr.finish(Duration::from_millis(50));
    if stdout.overflow || stderr.overflow {
        return Err(io::Error::other("compiler output exceeded its byte limit"));
    }
    if stdout.failed || stderr.failed {
        return Err(io::Error::other("compiler output did not close cleanly"));
    }
    Ok(CapturedOutput { status, stdout: stdout.bytes, stderr: stderr.bytes })
}

#[cfg(windows)]
fn executable_path(program: &str) -> PathBuf {
    let path = PathBuf::from(program);
    if path.components().count() > 1 {
        return path;
    }
    std::env::var_os("PATH")
        .into_iter()
        .flat_map(|paths| std::env::split_paths(&paths).collect::<Vec<_>>())
        .flat_map(|directory| {
            let candidate = directory.join(program);
            let with_extension = path.extension().is_none().then(|| candidate.with_extension("exe"));
            [Some(candidate), with_extension].into_iter().flatten()
        })
        .find(|candidate| candidate.is_file())
        .unwrap_or(path)
}

#[derive(Default)]
pub(crate) struct CapturedPipe {
    pub(crate) bytes: Vec<u8>,
    pub(crate) overflow: bool,
    pub(crate) failed: bool,
}

impl CapturedPipe {
    pub(crate) fn read_chunk(
        &mut self,
        stream: &mut dyn Read,
        chunk: &mut [u8],
        limit: usize,
    ) -> std::io::Result<usize> {
        let length = stream.read(chunk)?;
        let remaining = limit.saturating_sub(self.bytes.len());
        let kept = remaining.min(length);
        self.bytes.extend_from_slice(&chunk[..kept]);
        self.overflow = kept < length;
        Ok(length)
    }
}

#[cfg(any(unix, windows))]
pub(crate) struct PipeReader<R> {
    pipe: Option<R>,
    captured: CapturedPipe,
    limit: usize,
}

#[cfg(any(unix, windows))]
impl<R: Read> PipeReader<R> {
    pub(crate) fn poll(&mut self) {
        let mut chunk = [0; 8192];
        while let Some(pipe) = &mut self.pipe {
            match self.captured.read_chunk(pipe, &mut chunk, self.limit) {
                Ok(length) if length == 0 || self.captured.overflow => self.pipe = None,
                Ok(_) => {}
                Err(error) if matches!(error.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::Interrupted) => return,
                Err(_) => self.cancel(),
            }
        }
    }

    pub(crate) fn overflowed(&self) -> bool {
        self.captured.overflow
    }

    #[cfg(target_os = "linux")]
    pub(crate) fn is_open(&self) -> bool {
        self.pipe.is_some()
    }

    pub(crate) fn cancel(&mut self) {
        self.captured.failed |= self.pipe.take().is_some();
    }

    pub(crate) fn finish(mut self, drain_for: Duration) -> CapturedPipe {
        let deadline = Instant::now() + drain_for;
        loop {
            self.poll();
            if self.pipe.is_none() {
                return self.captured;
            }
            if Instant::now() >= deadline {
                self.cancel();
                return self.captured;
            }
            std::thread::sleep(Duration::from_millis(1));
        }
    }
}

#[cfg(unix)]
pub(crate) fn capture_pipe<R: Read + AsRawFd>(pipe: Option<R>, limit: usize) -> PipeReader<R> {
    let mut captured = CapturedPipe::default();
    let pipe = pipe.and_then(|pipe| {
        let fd = pipe.as_raw_fd();
        // Keep the existing file status flags. The verifier takes these
        // read ends before polling the child and never shares them.
        let flags = unsafe { libc::fcntl(fd, libc::F_GETFL) };
        if flags < 0 || unsafe { libc::fcntl(fd, libc::F_SETFL, flags | libc::O_NONBLOCK) } < 0 {
            captured.failed = true;
            return None;
        }
        Some(pipe)
    });
    PipeReader { pipe, captured, limit }
}

#[cfg(windows)]
pub(crate) fn capture_pipe(pipe: Option<std::fs::File>, limit: usize) -> PipeReader<VerifierPipe> {
    PipeReader { pipe: pipe.map(VerifierPipe), captured: CapturedPipe::default(), limit }
}

#[cfg(not(any(unix, windows)))]
pub(crate) struct PipeReader {
    cancelled: Arc<AtomicBool>,
    overflow: Arc<AtomicBool>,
    handle: Option<JoinHandle<CapturedPipe>>,
}

#[cfg(not(any(unix, windows)))]
impl PipeReader {
    pub(crate) fn poll(&mut self) {}

    pub(crate) fn overflowed(&self) -> bool {
        self.overflow.load(Ordering::Acquire)
    }

    pub(crate) fn cancel(&mut self) {
        self.cancelled.store(true, Ordering::Release);
    }

    pub(crate) fn finish(mut self, drain_for: Duration) -> CapturedPipe {
        let drain_deadline = Instant::now() + drain_for;
        loop {
            let finished = self.handle.as_ref().is_some_and(JoinHandle::is_finished);
            if finished {
                return self.handle.take().unwrap().join().unwrap_or(CapturedPipe {
                    failed: true,
                    ..CapturedPipe::default()
                });
            }
            if Instant::now() >= drain_deadline {
                self.cancel();
                break;
            }
            std::thread::sleep(Duration::from_millis(1));
        }
        let cancel_deadline = Instant::now() + Duration::from_millis(25);
        while Instant::now() < cancel_deadline {
            if self.handle.as_ref().is_some_and(JoinHandle::is_finished) {
                return self.handle.take().unwrap().join().unwrap_or(CapturedPipe {
                    failed: true,
                    ..CapturedPipe::default()
                });
            }
            std::thread::sleep(Duration::from_millis(1));
        }
        CapturedPipe {
            failed: true,
            ..CapturedPipe::default()
        }
    }
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn capture_pipe<R: Read + Send + 'static>(pipe: Option<R>, limit: usize) -> PipeReader {
    let cancelled = Arc::new(AtomicBool::new(false));
    let cancelled_in_reader = Arc::clone(&cancelled);
    let overflow = Arc::new(AtomicBool::new(false));
    let overflow_in_reader = Arc::clone(&overflow);
    let handle = std::thread::spawn(move || {
        let Some(mut pipe) = pipe else {
            return CapturedPipe::default();
        };
        let mut captured = CapturedPipe::default();
        let mut chunk = [0_u8; 8192];
        loop {
            if cancelled_in_reader.load(Ordering::Acquire) {
                captured.failed = true;
                break;
            }
            match captured.read_chunk(&mut pipe, &mut chunk, limit) {
                Ok(0) => break,
                Ok(_) if captured.overflow => {
                    overflow_in_reader.store(true, Ordering::Release);
                    break;
                }
                Ok(_) => {}
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(2));
                }
                Err(error) if error.kind() == std::io::ErrorKind::Interrupted => {}
                Err(_) => {
                    captured.failed = true;
                    break;
                }
            }
        }
        captured
    });
    PipeReader { cancelled, overflow, handle: Some(handle) }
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
    #[cfg(target_os = "linux")]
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
