//! Atomic explicit save (roadmap S11) — mirror of the retired TS save service (r-6d636c78).
//! Never overwrites by default; writes to a same-dir staging file then
//! renames atomically. Refusals are stable IO_ERROR diagnostics.

use std::path::{Path, PathBuf};

use crate::errors_constant::{YamPdfError, IO_ERROR, RESOURCE_MISSING};

pub struct SaveOptions {
    pub overwrite: bool,
}

/// Write PDF bytes to `path` atomically. Returns the resolved absolute path.
pub fn save(bytes: &[u8], path: &str, opts: &SaveOptions) -> Result<PathBuf, YamPdfError> {
    let target = Path::new(path);
    if target.exists() && !opts.overwrite {
        return Err(YamPdfError::new(
            IO_ERROR, "save",
            format!("refusing to overwrite existing file (pass overwrite:true): {}", target.display()),
        ));
    }
    let dir = target.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."));
    if !dir.exists() {
        return Err(YamPdfError::new(RESOURCE_MISSING, "save", format!("directory does not exist: {}", dir.display())));
    }
    // same-dir staging → atomic rename (same filesystem guarantee)
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let staging = dir.join(format!(".yampdf-save-{stamp:x}"));
    std::fs::create_dir(&staging)
        .map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("staging mkdir: {e}")))?;
    let tmp = staging.join("out.pdf");
    let result = (|| -> Result<(), YamPdfError> {
        std::fs::write(&tmp, bytes).map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("write: {e}")))?;
        std::fs::rename(&tmp, target).map_err(|e| YamPdfError::new(IO_ERROR, "save", format!("rename: {e}")))?;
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
}