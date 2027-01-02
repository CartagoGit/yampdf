//! Bounded file merge request for the local worker transport.

use std::path::Path;
use std::sync::{atomic::AtomicBool, OnceLock};
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};

use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT};
use crate::pdf::pdf_service::{merge_files_to_path_with_receipt, BulkMergeLimits};

pub(super) const OPERATION: &str = "mergeFiles";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ResourceLimits {
    input_path_bytes: usize,
    total_input_path_bytes: usize,
    input_file_bytes: u64,
    total_input_file_bytes: u64,
    objects: usize,
    pages: usize,
    output_bytes: u64,
    xref_bytes: usize,
    decoded_stream_bytes: usize,
    estimated_source_graph_bytes: usize,
}

struct RequestLimits {
    resources: ResourceLimits,
    max_paths: usize,
    max_deadline_ms: u64,
}

fn request_limits() -> &'static RequestLimits {
    static LIMITS: OnceLock<RequestLimits> = OnceLock::new();
    LIMITS.get_or_init(|| {
        let schema: Value = serde_json::from_str(include_str!("../../contract/job.schema.json"))
            .expect("embedded worker job schema must be JSON");
        let max_paths = schema["properties"]["filePaths"]["maxItems"]
            .as_u64()
            .and_then(|value| usize::try_from(value).ok())
            .expect("filePaths declares a maximum item count");
        let max_deadline_ms = schema["properties"]["deadlineMs"]["maximum"]
            .as_u64()
            .expect("deadlineMs declares a maximum duration");
        let resources = serde_json::from_value(schema["x-yampdf-file-merge-limits"].clone())
            .expect("embedded job schema specifies file merge resource limits");
        RequestLimits {
            resources,
            max_paths,
            max_deadline_ms,
        }
    })
}

/// Native per-source, retained-graph, and output bounds shared by other
/// worker page operations. Keep schema interpretation in this module.
pub(super) fn native_limits(max_inputs: usize) -> BulkMergeLimits {
    let request = request_limits();
    let resources = &request.resources;
    BulkMergeLimits::conservative(
        max_inputs,
        resources.input_file_bytes,
        resources.total_input_file_bytes,
        resources.objects,
        resources.pages,
        resources.output_bytes,
        resources.xref_bytes,
        resources.decoded_stream_bytes,
        resources.estimated_source_graph_bytes,
    )
}

pub(super) fn max_input_path_bytes() -> usize {
    request_limits().resources.input_path_bytes
}

pub(super) fn execute(job: &Value, cancel: &AtomicBool) -> Result<Value, YamPdfError> {
    let include_receipt = match job.get("includeFileMergeReceipt") {
        None => false,
        Some(Value::Bool(value)) => *value,
        Some(_) => return Err(invalid("includeFileMergeReceipt must be a boolean")),
    };
    let limits = request_limits();
    let resources = &limits.resources;
    if job.get("inputs").is_some() {
        return Err(invalid("mergeFiles requires filePaths instead of inputs"));
    }
    let paths = job["filePaths"]
        .as_array()
        .filter(|paths| !paths.is_empty() && paths.len() <= limits.max_paths)
        .ok_or_else(|| {
            invalid(format!(
                "filePaths must contain 1 to {} paths",
                limits.max_paths
            ))
        })?;
    let requested_output =
        path(&job["outputPath"], resources.input_path_bytes).ok_or_else(|| {
            invalid("outputPath must be a non-empty local path within the byte limit")
        })?;
    let overwrite = super::overwrite_flag(job, OPERATION)?;
    let deadline_ms = match job.get("deadlineMs") {
        None => limits.max_deadline_ms,
        Some(value) => value
            .as_u64()
            .filter(|value| (1..=limits.max_deadline_ms).contains(value))
            .ok_or_else(|| {
                invalid(format!(
                    "deadlineMs must be 1 to {}",
                    limits.max_deadline_ms
                ))
            })?,
    };
    let mut input_bytes = 0;
    let mut files = Vec::with_capacity(paths.len());
    for (index, value) in paths.iter().enumerate() {
        let value = path(value, resources.input_path_bytes).ok_or_else(|| {
            invalid(format!(
                "filePaths[{index}] must be a non-empty local path within the byte limit"
            ))
        })?;
        input_bytes += value.len();
        if input_bytes > resources.total_input_path_bytes {
            return Err(invalid(format!(
                "filePaths[{index}] exceeds the aggregate path byte limit"
            )));
        }
        files.push(Path::new(value));
    }
    let mut native = native_limits(limits.max_paths);
    native.max_duration = Duration::from_millis(deadline_ms);
    let receipt = merge_files_to_path_with_receipt(
        &files,
        Path::new(requested_output),
        overwrite,
        native,
        cancel,
    )
    .map_err(|error| YamPdfError::new(error.code, OPERATION, error.message))?;
    let path = receipt.path.to_str().unwrap_or(requested_output);
    if include_receipt {
        Ok(json!({ "path": path, "pages": receipt.pages, "byteLength": receipt.byte_length }))
    } else {
        Ok(json!({ "path": path }))
    }
}

fn path(value: &Value, max_bytes: usize) -> Option<&str> {
    value
        .as_str()
        .filter(|value| !value.is_empty() && value.len() <= max_bytes && !value.contains('\0'))
}

fn invalid(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(INVALID_INPUT, OPERATION, message)
}
