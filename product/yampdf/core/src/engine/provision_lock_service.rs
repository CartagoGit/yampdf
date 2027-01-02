//! Portable ownership of managed engine cache mutations.

use std::fs::{self, File, OpenOptions, TryLockError};
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};
use std::thread;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

const RETRY_INTERVAL: Duration = Duration::from_millis(100);

pub(crate) fn legacy_marker(root: &Path) -> PathBuf {
    root.join(".lock")
}

pub(crate) struct ProvisionLock {
    marker: PathBuf,
    _file: File,
}

impl Drop for ProvisionLock {
    fn drop(&mut self) {
        // The kernel claim stays held until the marker has been released.
        let _ = fs::remove_dir(&self.marker);
    }
}

pub(crate) fn acquire(root: &Path, timeout: Duration) -> io::Result<ProvisionLock> {
    acquire_controlled(root, timeout, None)
}

pub(crate) fn acquire_controlled(root: &Path, timeout: Duration, cancel: Option<&AtomicBool>) -> io::Result<ProvisionLock> {
    let deadline = Instant::now().checked_add(timeout).ok_or_else(|| io::Error::other("invalid provisioning lock deadline"))?;
    check_cancel(cancel)?;
    fs::create_dir_all(root)?;
    let mut options = OpenOptions::new();
    options.read(true).write(true).create(true).truncate(false);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600).custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;
        options.custom_flags(FILE_FLAG_OPEN_REPARSE_POINT);
    }
    // Keep this pathname stable after release so every process locks the same file.
    let file = options.open(root.join(".provision.lock"))?;
    let metadata = file.metadata()?;
    if !metadata.is_file() || reparse_point(&metadata) {
        return Err(io::Error::other("provisioning lock is not a regular file"));
    }
    loop {
        check_cancel(cancel)?;
        match file.try_lock() {
            Ok(()) => break,
            Err(TryLockError::WouldBlock) => wait_for_retry(deadline, cancel, "another provisioning holds the lock")?,
            Err(TryLockError::Error(error)) => return Err(error),
        }
    }

    let marker = legacy_marker(root);
    loop {
        check_cancel(cancel)?;
        match fs::create_dir(&marker) {
            Ok(()) => break,
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {
                // An older worker treats the directory as occupied. A new
                // owner can adopt an empty directory left by a crashed peer
                // because it already has the kernel lock.
                match fs::symlink_metadata(&marker) {
                    Ok(metadata) if metadata.is_dir() && !reparse_point(&metadata) => {
                        if let Some(entry) = fs::read_dir(&marker)?.next() {
                            entry?;
                            return Err(io::Error::other("provisioning marker directory is not empty"));
                        }
                        break;
                    }
                    Ok(_) => wait_for_retry(deadline, cancel, "a legacy provisioning marker is present")?,
                    Err(error) if error.kind() == ErrorKind::NotFound => {
                        wait_for_retry(deadline, cancel, "a legacy provisioning marker is present")?;
                    }
                    Err(error) => return Err(error),
                }
            }
            Err(error) => return Err(error),
        }
    }
    Ok(ProvisionLock { marker, _file: file })
}

#[cfg(windows)]
fn reparse_point(metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    metadata.file_attributes() & 0x0000_0400 != 0
}

#[cfg(not(windows))]
fn reparse_point(metadata: &fs::Metadata) -> bool { metadata.file_type().is_symlink() }

fn check_cancel(cancel: Option<&AtomicBool>) -> io::Result<()> {
    if cancel.is_some_and(|flag| flag.load(Ordering::Acquire)) {
        return Err(io::Error::new(ErrorKind::Interrupted, "engine provisioning cancelled"));
    }
    Ok(())
}

fn wait_for_retry(deadline: Instant, cancel: Option<&AtomicBool>, message: &str) -> io::Result<()> {
    check_cancel(cancel)?;
    let remaining = deadline.saturating_duration_since(Instant::now());
    if remaining.is_zero() { return Err(io::Error::new(ErrorKind::TimedOut, format!("{message} (timeout)"))); }
    thread::sleep(remaining.min(RETRY_INTERVAL));
    Ok(())
}
