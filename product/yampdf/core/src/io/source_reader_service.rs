//! Bounded local document reads for UTF-8 sources and binary input.

use std::{
    fs::{self, OpenOptions},
    io::Read,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};

use crate::contract::{
    errors_constant::{YamPdfError, CANCELLED, INVALID_INPUT, IO_ERROR},
    job_contract::enforce_render_source_bytes,
};

pub(crate) fn read_source(
    path: &Path,
    limit: usize,
    operation: &str,
    name: &str,
    read_error_code: &'static str,
) -> Result<String, YamPdfError> {
    let bytes = read_source_bytes(path, limit, operation, name, read_error_code, None)?;
    String::from_utf8(bytes)
        .map_err(|_| YamPdfError::new(INVALID_INPUT, operation, format!("{name} is not valid UTF-8")))
}

/// The opened file handle is authoritative; reject nonregular replacements
/// and growth beyond the caller's canonical byte budget. The optional flag
/// allows the native CLI to cancel bounded local binary reads.
pub(crate) fn read_source_bytes(
    path: &Path,
    limit: usize,
    operation: &str,
    name: &str,
    read_error_code: &'static str,
    cancel: Option<&AtomicBool>,
) -> Result<Vec<u8>, YamPdfError> {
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
    let mut file = file.take(limit as u64 + 1);
    if let Some(cancel) = cancel {
        let mut chunk = [0u8; 64 * 1024];
        loop {
            if cancel.load(Ordering::Relaxed) {
                return Err(YamPdfError::new(CANCELLED, operation, format!("{name} read cancelled")));
            }
            let count = file.read(&mut chunk).map_err(read_error)?;
            if count == 0 { break; }
            bytes.try_reserve(count).map_err(|_| YamPdfError::new(IO_ERROR, operation, format!("could not reserve {name} buffer")))?;
            bytes.extend_from_slice(&chunk[..count]);
        }
    } else { file.read_to_end(&mut bytes).map_err(read_error)?; }
    enforce_render_source_bytes(bytes.len(), limit, operation, name)?;
    Ok(bytes)
}

/// These operations retain all PDFs in memory. Charge actual bytes against a
/// single decoded-input budget, unlike the streaming file merge protocol.
pub(crate) fn read_pdf_inputs(
    inputs: &[serde_json::Value],
    operation: &str,
    cancel: &AtomicBool,
) -> Result<Vec<Vec<u8>>, YamPdfError> {
    let budget = crate::contract::job_contract::inline_pdf_limits().0.aggregate_decoded_bytes;
    read_pdf_inputs_with_budget(inputs, operation, cancel, budget)
}

fn read_pdf_inputs_with_budget(
    inputs: &[serde_json::Value],
    operation: &str,
    cancel: &AtomicBool,
    mut remaining: usize,
) -> Result<Vec<Vec<u8>>, YamPdfError> {
    let mut buffers = Vec::new();
    for (index, input) in inputs.iter().enumerate() {
        let path = input.as_str().ok_or_else(|| {
            YamPdfError::new(INVALID_INPUT, operation, format!("inputs[{index}] must be a path (a string)"))
        })?;
        let bytes = read_source_bytes(
            Path::new(path), remaining, operation, &format!("inputs[{index}] ({path})"),
            crate::contract::errors_constant::RESOURCE_MISSING, Some(cancel),
        )?;
        remaining -= bytes.len();
        buffers.push(bytes);
    }
    Ok(buffers)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{contract::errors_constant::RESOURCE_MISSING, io::process_guard::TempDir};

    #[test]
    fn buffered_pdf_inputs_charge_each_read_against_the_remaining_budget() {
        let directory = TempDir::create(&std::env::temp_dir(), "pdf-source-limit-").unwrap();
        let file = directory.path().join("input");
        fs::write(&file, b"abc").unwrap();
        let inputs = [serde_json::json!(file), serde_json::json!(file)];
        let cancel = AtomicBool::new(false);
        let read = |budget| read_pdf_inputs_with_budget(&inputs, "merge", &cancel, budget);
        assert_eq!(read(6).unwrap().len(), 2);
        let error = read(5).unwrap_err();
        assert_eq!(error.code, INVALID_INPUT);
        assert!(error.message.contains("inputs[1]"));
        cancel.store(true, Ordering::Relaxed);
        assert_eq!(read(6).unwrap_err().code, CANCELLED);
    }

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
