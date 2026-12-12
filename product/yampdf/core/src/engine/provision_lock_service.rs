//! Portable ownership of managed engine cache mutations.

use std::fs::{self, File, OpenOptions, TryLockError};
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

const RETRY_INTERVAL: Duration = Duration::from_millis(100);

pub(super) fn legacy_marker(root: &Path) -> PathBuf {
    root.join(".lock")
}

pub(super) struct ProvisionLock {
    marker: PathBuf,
    _file: File,
}

impl Drop for ProvisionLock {
    fn drop(&mut self) {
        // The kernel claim stays held until the marker has been released.
        let _ = fs::remove_dir(&self.marker);
    }
}

pub(super) fn acquire(root: &Path, timeout: Duration) -> io::Result<ProvisionLock> {
    fs::create_dir_all(root)?;
    let mut options = OpenOptions::new();
    options.read(true).write(true).create(true).truncate(false);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600).custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    }
    // Keep this pathname stable after release so every process locks the same file.
    let file = options.open(root.join(".provision.lock"))?;
    if !file.metadata()?.is_file() {
        return Err(io::Error::other("provisioning lock is not a regular file"));
    }
    let deadline = Instant::now() + timeout;
    loop {
        match file.try_lock() {
            Ok(()) => break,
            Err(TryLockError::WouldBlock) => wait_for_retry(deadline, "another provisioning holds the lock")?,
            Err(TryLockError::Error(error)) => return Err(error),
        }
    }

    let marker = legacy_marker(root);
    loop {
        match fs::create_dir(&marker) {
            Ok(()) => break,
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {
                // An older worker treats the directory as occupied. A new
                // owner can adopt an empty directory left by a crashed peer
                // because it already has the kernel lock.
                match fs::symlink_metadata(&marker) {
                    Ok(metadata) if metadata.is_dir() => {
                        if let Some(entry) = fs::read_dir(&marker)?.next() {
                            entry?;
                            return Err(io::Error::other("provisioning marker directory is not empty"));
                        }
                        break;
                    }
                    Ok(_) => wait_for_retry(deadline, "a legacy provisioning marker is present")?,
                    Err(error) if error.kind() == ErrorKind::NotFound => {
                        wait_for_retry(deadline, "a legacy provisioning marker is present")?;
                    }
                    Err(error) => return Err(error),
                }
            }
            Err(error) => return Err(error),
        }
    }
    Ok(ProvisionLock { marker, _file: file })
}

fn wait_for_retry(deadline: Instant, message: &str) -> io::Result<()> {
    let remaining = deadline.saturating_duration_since(Instant::now());
    if remaining.is_zero() {
        return Err(io::Error::new(ErrorKind::TimedOut, format!("{message} (timeout)")));
    }
    thread::sleep(remaining.min(RETRY_INTERVAL));
    Ok(())
}
