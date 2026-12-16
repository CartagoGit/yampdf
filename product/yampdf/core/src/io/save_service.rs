//! Stage the complete document privately on the destination filesystem, then
//! publish it with one filesystem operation. The default exclusive publication
//! protects an existing target, including one created by a concurrent writer.

use std::io::Write;
use std::path::{Path, PathBuf};

use crate::contract::errors_constant::{YamPdfError, IO_ERROR, RESOURCE_MISSING};
use crate::io::process_guard::{create_private_file, TempDir};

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

/// Publish a complete staging file on the same filesystem. An exclusive rename
/// or hard link makes the full file visible in a single operation.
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
        libc::EXDEV | libc::EINVAL | libc::ENOSYS | libc::EOPNOTSUPP => {
            return Publish::Unsupported;
        }
        _ => {
            return Publish::Failed(YamPdfError::new(
                IO_ERROR,
                "save",
                format!("rename: errno {errno}"),
            ))
        }
    }
}

/// Use an exclusive hard link on platforms without this rename primitive.
#[cfg(not(all(target_os = "linux", target_arch = "x86_64")))]
fn rename_noreplace(_tmp: &Path, _target: &Path) -> Publish {
    Publish::Unsupported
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
    let staging = TempDir::create(dir, ".yampdf-save-")
        .map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("staging mkdir: {e}")))?;
    let tmp = staging.path().join("out.pdf");
    create_private_file(&tmp)
        .and_then(|mut file| file.write_all(bytes))
        .map_err(|error| YamPdfError::new(IO_ERROR, "save", format!("write staging: {error}")))?;
    publish_staged_file(&tmp, target, opts.overwrite)?;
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

    /// Abort a save during staging and verify the destination never gets a file.
    #[cfg(unix)]
    #[test]
    fn a_failed_write_leaves_no_partial_file() {
        if std::env::var("YAMPDF_SAVE_LIMITED_CHILD").is_ok() {
            let dir = PathBuf::from(std::env::var("YAMPDF_SAVE_LIMITED_DIR").unwrap());
            let target = dir.join("out.pdf");
            let payload = vec![b'x'; 64 * 1024];
            let err = save(&payload, target.to_str().unwrap(), &SaveOptions { overwrite: false })
                .expect_err("the write must fail under the file-size limit");
            assert_eq!(err.code, IO_ERROR);
            assert!(
                !target.exists(),
                "a failed write must leave no file behind, found {} bytes",
                std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0)
            );
            assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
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
            .arg("trap '' XFSZ; ulimit -f 4; exec \"$1\" --exact \"$2\" --nocapture")
            .arg("save-limited-child")
            .arg(exe)
            .arg(TEST_NAME)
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

    #[cfg(unix)]
    #[test]
    fn saved_pdf_uses_private_file_permissions() {
        use std::os::unix::fs::PermissionsExt;

        let dir = TempDir::create(&std::env::temp_dir(), "yampdf-save-mode-").unwrap();
        let target = dir.path().join("out.pdf");
        save(b"payload", target.to_str().unwrap(), &SaveOptions { overwrite: false }).unwrap();
        assert_eq!(std::fs::metadata(target).unwrap().permissions().mode() & 0o077, 0);
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
