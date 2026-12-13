//! Atomic explicit save — no overwrite by default, same-dir staging + rename.
//! Never overwrites by default; writes to a same-dir staging file then
//! renames atomically. Refusals are stable IO_ERROR diagnostics.
//!
//! The "no overwrite" guarantee is ATOMIC: the decision to create the target
//! is made by the filesystem in one step (an exclusive hard link, an exclusive
//! rename, or an exclusive create), never by a check followed by a write. A
//! check-then-write pair leaves a window in which a concurrent writer creates
//! the target and the publish silently replaces it.
//!
//! The guarantee has a second half: the target NEVER holds a partial
//! document. The exclusive create is the only primitive that writes into the
//! target, and it removes what it created when the write fails, so a failed
//! save leaves no truncated PDF behind.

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

/// The result of one exclusive publish attempt.
#[derive(Debug)]
enum Publish {
    /// The target now holds the published bytes.
    Done,
    /// The target already exists — never replace it.
    Exists,
    /// The filesystem cannot publish exclusively with this primitive.
    Unsupported,
    /// The publish failed.
    Failed(YamPdfError),
}

/// Publish `tmp` as `target` without ever replacing an existing file.
///
/// Three primitives, in order, and every one of them decides the existence
/// of the target in ONE filesystem step:
///
/// 1. `renameat2(RENAME_NOREPLACE)` — atomic AND exclusive: the target
///    appears whole, and only when it did not exist. The kernel does the
///    exclusive lookup itself, so it works on every filesystem that can
///    rename, and it needs no extra space.
/// 2. `hard_link` — atomic AND exclusive too, and the only exclusive
///    primitive on the platforms without `renameat2`.
/// 3. An exclusive create (`create_new`) — exclusive, but NOT atomic: the
///    target becomes visible before its bytes are all there. It is the last
///    resort, and it removes what it created when the write fails.
fn link_into_place(tmp: &Path, target: &Path, bytes: &[u8]) -> Result<(), YamPdfError> {
    match rename_noreplace(tmp, target) {
        Publish::Done => return Ok(()),
        Publish::Exists => return Err(refusal(target)),
        Publish::Failed(e) => return Err(e),
        Publish::Unsupported => {}
    }
    match std::fs::hard_link(tmp, target) {
        Ok(()) => {
            // `tmp` and `target` are the same inode now; drop the staging name.
            let _ = std::fs::remove_file(tmp);
            Ok(())
        }
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => Err(refusal(target)),
        Err(_) => create_exclusive(target, bytes),
    }
}

/// Publish an already-complete same-filesystem staging file without buffering
/// its contents in memory. This shares the same atomic no-overwrite
/// primitives as `save`; unlike the byte-slice path, it does not fall back to
/// copying into a visible target.
pub(crate) fn publish_staged_file(
    tmp: &Path,
    target: &Path,
    overwrite: bool,
) -> Result<(), YamPdfError> {
    if overwrite {
        return std::fs::rename(tmp, target)
            .map_err(|error| YamPdfError::new(IO_ERROR, "save", format!("rename: {error}")));
    }
    match rename_noreplace(tmp, target) {
        Publish::Done => Ok(()),
        Publish::Exists => Err(refusal(target)),
        Publish::Failed(error) => Err(error),
        Publish::Unsupported => match std::fs::hard_link(tmp, target) {
            Ok(()) => {
                let _ = std::fs::remove_file(tmp);
                Ok(())
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => Err(refusal(target)),
            Err(error) => Err(YamPdfError::new(IO_ERROR, "save", format!("publish: {error}"))),
        },
    }
}

/// Publish the staged file with `renameat2(RENAME_NOREPLACE)` (Linux x64).
///
/// Atomic and exclusive in ONE step: the target appears whole, and only when
/// it did not exist. The staged file needs no extra space, so this path also
/// works on a filesystem that is full.
#[cfg(all(target_os = "linux", target_arch = "x86_64"))]
fn rename_noreplace(tmp: &Path, target: &Path) -> Publish {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    let c_tmp = match CString::new(tmp.as_os_str().as_bytes()) {
        Ok(v) => v,
        Err(_) => return Publish::Unsupported,
    };
    let c_target = match CString::new(target.as_os_str().as_bytes()) {
        Ok(v) => v,
        Err(_) => return Publish::Unsupported,
    };
    const SYS_RENAMEAT2: u64 = 316; // x86_64
    const AT_FDCWD: i64 = -100;
    const RENAME_NOREPLACE: u64 = 1;
    let ret: i64;
    unsafe {
        std::arch::asm!(
            "syscall",
            inlateout("rax") SYS_RENAMEAT2 => ret,
            in("rdi") AT_FDCWD,
            in("rsi") c_tmp.as_ptr(),
            in("rdx") AT_FDCWD,
            in("r10") c_target.as_ptr(),
            in("r8") RENAME_NOREPLACE,
            lateout("rcx") _,
            lateout("r11") _,
            options(nostack)
        );
    }
    if ret == 0 {
        return Publish::Done;
    }
    // A raw syscall returns the negative errno in the return register and
    // does NOT set the thread-local `errno`: the code must read the value
    // the syscall returned, never `last_os_error()`.
    let errno = (-ret) as i32;
    match errno {
        17 => return Publish::Exists,                           // EEXIST
        18 | 22 | 38 => return Publish::Unsupported,             // EXDEV | EINVAL | ENOSYS
        _ => {
            return Publish::Failed(YamPdfError::new(
                IO_ERROR,
                "save",
                format!("rename: errno {errno}"),
            ))
        }
    }
}

/// No exclusive rename on this platform: the exclusive create is the last
/// resort everywhere else.
#[cfg(not(all(target_os = "linux", target_arch = "x86_64")))]
fn rename_noreplace(_tmp: &Path, _target: &Path) -> Publish {
    Publish::Unsupported
}

/// Create `target` exclusively and write `bytes` into it.
///
/// The target becomes visible before its bytes are all there, so a write that
/// fails removes the file it created: a failed save must never leave a
/// truncated document behind.
fn create_exclusive(target: &Path, bytes: &[u8]) -> Result<(), YamPdfError> {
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
    if let Err(e) = f.write_all(bytes) {
        // The target holds a truncated document: remove it before failing.
        drop(f);
        let _ = std::fs::remove_file(target);
        return Err(YamPdfError::new(IO_ERROR, "save", format!("write: {e}")));
    }
    Ok(())
}

/// Write PDF bytes to `path` atomically. Returns the resolved absolute path.
pub fn save(bytes: &[u8], path: &str, opts: &SaveOptions) -> Result<PathBuf, YamPdfError> {
    stage_and_publish(bytes, path, opts, |tmp, target| {
        if opts.overwrite {
            publish_staged_file(tmp, target, true)
        } else {
            link_into_place(tmp, target, bytes)
        }
    })
}

/// Save a complete document with strict atomic publication on the destination filesystem.
#[cfg(feature = "pdf-signatures")]
pub(crate) fn save_atomic(bytes: &[u8], path: &str, opts: &SaveOptions) -> Result<PathBuf, YamPdfError> {
    stage_and_publish(bytes, path, opts, |tmp, target| {
        publish_staged_file(tmp, target, opts.overwrite)
    })
}

fn stage_and_publish(
    bytes: &[u8],
    path: &str,
    opts: &SaveOptions,
    publish: impl FnOnce(&Path, &Path) -> Result<(), YamPdfError>,
) -> Result<PathBuf, YamPdfError> {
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
    let result = std::fs::write(&tmp, bytes)
        .map_err(|error| YamPdfError::new(IO_ERROR, "save", format!("write: {error}")))
        .and_then(|()| publish(&tmp, target));
    let _ = std::fs::remove_dir_all(&staging);
    result?;
    Ok(std::fs::canonicalize(target).unwrap_or_else(|_| target.to_path_buf()))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The name the test harness gives this test: the child process runs it
    /// alone, under a file-size limit that makes its write fail.
    const TEST_NAME: &str = "io::save_service::tests::a_failed_write_leaves_no_partial_file";

    /// A directory of this test's own, so the tests never share a path.
    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "yampdf-save-{tag}-{:x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// The exclusive rename publishes the staged file whole, and refuses an
    /// existing target without touching it.
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    #[test]
    fn the_exclusive_rename_publishes_and_refuses() {
        let dir = temp_dir("rename");
        let staged = dir.join("staged.pdf");
        let target = dir.join("out.pdf");
        std::fs::write(&staged, b"payload").unwrap();
        assert!(
            matches!(rename_noreplace(&staged, &target), Publish::Done),
            "the exclusive rename must publish"
        );
        assert_eq!(std::fs::read(&target).unwrap(), b"payload");
        let second = dir.join("second.pdf");
        std::fs::write(&second, b"other").unwrap();
        assert!(
            matches!(rename_noreplace(&second, &target), Publish::Exists),
            "the exclusive rename must refuse an existing target"
        );
        assert_eq!(std::fs::read(&target).unwrap(), b"payload");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// The exclusive link publishes the staged file whole, and refuses an
    /// existing target without touching it. It is the primitive the
    /// platforms without `renameat2` publish with.
    #[test]
    fn the_exclusive_link_publishes_and_refuses() {
        let dir = temp_dir("link");
        let staged = dir.join("staged.pdf");
        let target = dir.join("out.pdf");
        std::fs::write(&staged, b"payload").unwrap();
        assert!(
            std::fs::hard_link(&staged, &target).is_ok(),
            "the exclusive link must publish"
        );
        assert_eq!(std::fs::read(&target).unwrap(), b"payload");
        let second = dir.join("second.pdf");
        std::fs::write(&second, b"other").unwrap();
        let refused = std::fs::hard_link(&second, &target);
        assert_eq!(
            refused.unwrap_err().kind(),
            std::io::ErrorKind::AlreadyExists,
            "the exclusive link must refuse an existing target"
        );
        assert_eq!(std::fs::read(&target).unwrap(), b"payload");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A failed write must not leave a partial document behind.
    ///
    /// The exclusive create is the only primitive that writes into the
    /// target, so it is the only place a truncated file can appear. The
    /// write is made to fail with a file-size limit (`RLIMIT_FSIZE`): the
    /// child runs under `ulimit -f`, so the payload cannot be written whole.
    /// `SIGXFSZ` is ignored in the child, so the limit surfaces as an error
    /// instead of killing the process.
    #[test]
    fn a_failed_write_leaves_no_partial_file() {
        if std::env::var("YAMPDF_SAVE_LIMITED_CHILD").is_ok() {
            let dir = PathBuf::from(std::env::var("YAMPDF_SAVE_LIMITED_DIR").unwrap());
            let target = dir.join("out.pdf");
            let payload = vec![b'x'; 64 * 1024];
            let err = create_exclusive(&target, &payload)
                .expect_err("the write must fail under the file-size limit");
            assert_eq!(err.code, IO_ERROR);
            assert!(
                !target.exists(),
                "a failed write must leave no file behind, found {} bytes",
                std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0)
            );
            return;
        }
        let dir = std::env::temp_dir().join(format!(
            "yampdf-save-limit-{:x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = std::env::current_exe().unwrap();
        let status = std::process::Command::new("sh")
            .arg("-c")
            .arg(format!(
                "trap '' 25; ulimit -f 4; exec {} --exact {} --nocapture",
                exe.display(),
                TEST_NAME
            ))
            .env("YAMPDF_SAVE_LIMITED_CHILD", "1")
            .env("YAMPDF_SAVE_LIMITED_DIR", &dir)
            .output()
            .expect("the child must run");
        let _ = std::fs::remove_dir_all(&dir);
        assert!(
            status.status.success(),
            "the child must observe no partial file\nstdout: {}\nstderr: {}",
            String::from_utf8_lossy(&status.stdout),
            String::from_utf8_lossy(&status.stderr)
        );
    }
}
