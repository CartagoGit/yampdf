//! Atomic explicit save — no overwrite by default, same-dir staging + rename.
//! Never overwrites by default; writes to a same-dir staging file then
//! renames atomically. Refusals are stable IO_ERROR diagnostics.
//!
//! The "no overwrite" guarantee is ATOMIC: the decision to create the target
//! is made by the filesystem in one step (an exclusive hard link, or an
//! exclusive create), never by a check followed by a write. A check-then-write
//! pair leaves a window in which a concurrent writer creates the target and
//! the rename silently replaces it.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use crate::contract::errors_constant::{YamPdfError, IO_ERROR, RESOURCE_MISSING};

/// Distinguishes staging directories of concurrent saves in one process:
/// two saves in the same nanosecond must not share a staging directory.
static STAGING_SEQ: AtomicU64 = AtomicU64::new(0);

pub struct SaveOptions {
    pub overwrite: bool,
}

/// The stable refusal diagnostic for an existing target.
fn refusal(target: &Path) -> YamPdfError {
    YamPdfError::new(
        IO_ERROR,
        "save",
        format!(
            "refusing to overwrite existing file (pass overwrite:true): {}",
            target.display()
        ),
    )
}

/// Create `target` from the staged file `tmp` without ever replacing an
/// existing file.
///
/// `std::fs::hard_link` fails with `AlreadyExists` when the target exists, so
/// the existence decision and the creation happen in ONE filesystem step:
/// there is no window between a check and a write. Filesystems that cannot
/// hard-link fall back to an exclusive create (`create_new`), which carries
/// the same guarantee.
fn link_into_place(tmp: &Path, target: &Path, bytes: &[u8]) -> Result<(), YamPdfError> {
    match std::fs::hard_link(tmp, target) {
        Ok(()) => {
            // `tmp` and `target` are the same inode now; drop the staging name.
            let _ = std::fs::remove_file(tmp);
            Ok(())
        }
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => Err(refusal(target)),
        Err(_) => {
            // No hard links here (or the staging file is on another device):
            // an exclusive create is still atomic for the existence check.
            let mut f = std::fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(target)
                .map_err(|e| {
                    if e.kind() == std::io::ErrorKind::AlreadyExists {
                        refusal(target)
                    } else {
                        YamPdfError::new(IO_ERROR, "save", format!("create: {e}"))
                    }
                })?;
            f.write_all(bytes)
                .map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("write: {e}")))
        }
    }
}

/// Write PDF bytes to `path` atomically. Returns the resolved absolute path.
pub fn save(bytes: &[u8], path: &str, opts: &SaveOptions) -> Result<PathBuf, YamPdfError> {
    let target = Path::new(path);
    if target.exists() && !opts.overwrite {
        return Err(refusal(target));
    }
    let dir = target.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."));
    if !dir.exists() {
        return Err(YamPdfError::new(RESOURCE_MISSING, "save", format!("directory does not exist: {}", dir.display())));
    }
    // same-dir staging → atomic rename (same filesystem guarantee)
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let seq = STAGING_SEQ.fetch_add(1, Ordering::Relaxed);
    let staging = dir.join(format!(".yampdf-save-{stamp:x}-{seq:x}"));
    std::fs::create_dir(&staging)
        .map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("staging mkdir: {e}")))?;
    let tmp = staging.join("out.pdf");
    let result = (|| -> Result<(), YamPdfError> {
        std::fs::write(&tmp, bytes).map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("write: {e}")))?;
        if opts.overwrite {
            std::fs::rename(&tmp, target).map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("rename: {e}")))?;
        } else {
            link_into_place(&tmp, target, bytes)?;
        }
        Ok(())
    })();
    let _ = std::fs::remove_dir_all(&staging);
    result?;
    Ok(std::fs::canonicalize(target).unwrap_or_else(|_| target.to_path_buf()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_overwrite_by_default() {
        let dir = std::env::temp_dir().join(format!("yampdf-save-test-{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("a.pdf");
        std::fs::write(&p, b"old").unwrap();
        let e = save(b"new", p.to_str().unwrap(), &SaveOptions { overwrite: false }).unwrap_err();
        assert_eq!(e.code, IO_ERROR);
        assert_eq!(std::fs::read(&p).unwrap(), b"old");
        save(b"new", p.to_str().unwrap(), &SaveOptions { overwrite: true }).unwrap();
        assert_eq!(std::fs::read(&p).unwrap(), b"new");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_dir_is_resource_missing() {
        let e = save(b"x", "/nonexistent-yampdf-dir/out.pdf", &SaveOptions { overwrite: false }).unwrap_err();
        assert_eq!(e.code, RESOURCE_MISSING);
    }

    #[test]
    fn concurrent_saves_have_exactly_one_winner() {
        // The "no overwrite" guarantee must be ATOMIC. A check-then-write
        // implementation lets every writer that passes the check through, and
        // the last rename wins. With an atomic create, exactly ONE writer may
        // create the file and every other must be refused.
        let dir = std::env::temp_dir().join(format!("yampdf-save-race-{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("race.pdf");
        let writers = 8;
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(writers));
        let mut handles = Vec::new();
        for i in 0..writers {
            let p = p.clone();
            let barrier = barrier.clone();
            handles.push(std::thread::spawn(move || {
                barrier.wait();
                let payload = format!("writer-{i}");
                save(payload.as_bytes(), p.to_str().unwrap(), &SaveOptions { overwrite: false })
            }));
        }
        let mut created = 0;
        let mut refused = 0;
        for h in handles {
            match h.join().unwrap() {
                Ok(_) => created += 1,
                Err(e) => {
                    assert_eq!(e.code, IO_ERROR, "a losing writer must be refused with IO_ERROR");
                    refused += 1;
                }
            }
        }
        assert_eq!(created, 1, "exactly one writer may create the file");
        assert_eq!(refused, writers - 1);
        // The winner's payload is the one that survived — never a mix.
        let content = std::fs::read(&p).unwrap();
        assert!(content.starts_with(b"writer-"), "unexpected content: {content:?}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn overwrite_true_replaces_the_file() {
        let dir = std::env::temp_dir().join(format!("yampdf-save-overwrite-{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("b.pdf");
        std::fs::write(&p, b"old").unwrap();
        save(b"new", p.to_str().unwrap(), &SaveOptions { overwrite: true }).unwrap();
        assert_eq!(std::fs::read(&p).unwrap(), b"new");
        let _ = std::fs::remove_dir_all(&dir);
    }
}