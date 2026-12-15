//! Bounded UTF-8 reads for local document sources and private snapshots.

use std::{
    fs::{self, OpenOptions},
    io::Read,
    path::Path,
};

use crate::contract::{
    errors_constant::{YamPdfError, INVALID_INPUT},
    job_contract::enforce_render_source_bytes,
};

pub(crate) fn read_source(
    path: &Path,
    limit: usize,
    operation: &str,
    name: &str,
    read_error_code: &'static str,
) -> Result<String, YamPdfError> {
    let read_error = |error| YamPdfError::new(read_error_code, operation, format!("{name}: {error}"));
    let invalid_kind = || YamPdfError::new(INVALID_INPUT, operation, format!("{name} must be a regular file"));
    if !fs::metadata(path).map_err(read_error)?.is_file() {
        return Err(invalid_kind());
    }
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        // A path replaced after the metadata check must not block opening.
        options.custom_flags(libc::O_NONBLOCK);
    }
    let file = options.open(path).map_err(read_error)?;
    let metadata = file.metadata().map_err(read_error)?;
    if !metadata.is_file() {
        return Err(invalid_kind());
    }
    let declared_size = usize::try_from(metadata.len()).unwrap_or(usize::MAX);
    enforce_render_source_bytes(declared_size, limit, operation, name)?;

    let mut bytes = Vec::new();
    file.take(limit as u64 + 1).read_to_end(&mut bytes).map_err(read_error)?;
    enforce_render_source_bytes(bytes.len(), limit, operation, name)?;
    String::from_utf8(bytes)
        .map_err(|_| YamPdfError::new(INVALID_INPUT, operation, format!("{name} is not valid UTF-8")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{contract::errors_constant::RESOURCE_MISSING, io::process_guard::TempDir};

    #[test]
    fn render_source_budget_accepts_exact_utf8_bytes_and_rejects_bad_sources() {
        let directory = TempDir::create(&std::env::temp_dir(), "render-source-limit-").unwrap();
        let file = directory.path().join("input");
        let read = || read_source(&file, 4, "render", "htmlFile", RESOURCE_MISSING);
        assert_eq!(read().unwrap_err().code, RESOURCE_MISSING);
        fs::write(&file, "é").unwrap();
        assert_eq!(read().unwrap(), "é");
        fs::write(&file, "éé").unwrap();
        assert_eq!(read().unwrap(), "éé");
        fs::write(&file, "ééa").unwrap();
        assert_eq!(read().unwrap_err().code, INVALID_INPUT);
        fs::write(&file, [0xff]).unwrap();
        assert_eq!(read().unwrap_err().code, INVALID_INPUT);
        assert_eq!(
            read_source(directory.path(), 4, "render", "htmlFile", RESOURCE_MISSING).unwrap_err().code,
            INVALID_INPUT,
        );
    }
}
