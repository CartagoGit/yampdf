//! Worker transport — framed protocol v0: ONE JSON job per line on stdin;
//! response frames = 4B BE header length + JSON header + optional payload.
//! Diagnostics travel INSIDE frames. Host callbacks never cross the boundary.
//! Pure std I/O with write-all loops (no async runtime, no truncation).

use std::{io::{BufRead, Read, Write}, sync::atomic::AtomicBool, time::Instant};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};

use super::bulk_merge_request;
use super::signer_registry_service::SignerRegistry;
use crate::contract::capability_registry::capability_catalog;
use crate::contract::errors_constant::YamPdfError;
use crate::contract::job_contract::{file_repeat_request, inline_pdf_limits, page_arrangement_limits, CONTRACT_VERSION};
use crate::engine::engine_service::ApprovedEngine;
use crate::pdf::pdf_service::{arrange_pages_in_order, inspect, inspect_catalog, merge, merge_inline_bytes, split, CatalogInspection, InspectResult, PageParity, PageSelection};
use crate::contract::job_contract::image_evidence_limits;
use crate::render::planner_service::{execute, execute_file_repeat, file_repeat_remaining, PlannerOptions};

fn verify_signatures_job(job: &Value, op: &str) -> Result<Vec<u8>, YamPdfError> {
    #[cfg(not(feature = "pdf-signatures"))]
    {
        let _ = job;
        return Err(YamPdfError::new(
            "UNSUPPORTED_CAPABILITY",
            op,
            "PDF signature verification requires the optional pdf-signatures feature",
        ));
    }
    #[cfg(feature = "pdf-signatures")]
    {
        use crate::contract::job_contract::signature_verification_limits;
        use crate::pdf::signature_cms_service::verify_document_signatures;

        let limits = signature_verification_limits();

        let has_inline = job.get("bytesBase64").is_some();
        let has_paths = job.get("inputs").is_some();
        if has_inline == has_paths {
            return Err(YamPdfError::new(
                "INVALID_INPUT",
                op,
                "verifySignatures accepts exactly one PDF path or bytesBase64",
            ));
        }
        let pdf = if has_inline {
            let encoded = job["bytesBase64"].as_str().ok_or_else(|| {
                YamPdfError::new("INVALID_INPUT", op, "bytesBase64 must be a base64 string")
            })?;
            inline_pdf_size(encoded, "bytesBase64", op)?;
            decode_inline_pdf(encoded, "bytesBase64", op)?
        } else {
            let inputs = job["inputs"].as_array().filter(|items| items.len() == 1).ok_or_else(|| {
                YamPdfError::new("INVALID_INPUT", op, "verifySignatures requires exactly one input path")
            })?;
            let path = path_of(&inputs[0], "inputs[0]", op)?;
            if path.is_empty() || path.len() > limits.path_bytes {
                return Err(YamPdfError::new("INVALID_INPUT", op, format!("inputs[0] path is empty or exceeds {} bytes", limits.path_bytes)));
            }
            let metadata = std::fs::symlink_metadata(&path).map_err(|error| {
                if error.kind() == std::io::ErrorKind::NotFound {
                    YamPdfError::new("RESOURCE_MISSING", op, "PDF input is unavailable")
                } else {
                    YamPdfError::new("IO_ERROR", op, "could not inspect PDF input")
                }
            })?;
            if !metadata.file_type().is_file() {
                return Err(YamPdfError::new("INVALID_INPUT", op, "inputs[0] must be a regular file"));
            }
            let file = open_signature_file(&path).map_err(|_| {
                YamPdfError::new("IO_ERROR", op, "could not open PDF input as a regular file")
            })?;
            let metadata = file.metadata().map_err(|_| YamPdfError::new("IO_ERROR", op, "could not inspect opened PDF input"))?;
            if !metadata.is_file() {
                return Err(YamPdfError::new("INVALID_INPUT", op, "inputs[0] must be a regular file"));
            }
            if metadata.len() > limits.file_pdf_bytes as u64 {
                return Err(YamPdfError::new("INVALID_INPUT", op, "PDF input exceeds the signature verification size limit"));
            }
            let mut bytes = Vec::new();
            file.take(limits.file_pdf_bytes as u64 + 1)
                .read_to_end(&mut bytes)
                .map_err(|_| YamPdfError::new("IO_ERROR", op, "could not read PDF input"))?;
            if bytes.len() > limits.file_pdf_bytes {
                return Err(YamPdfError::new("INVALID_INPUT", op, "PDF input exceeds the signature verification size limit"));
            }
            bytes
        };

        let anchors = match job.get("trustedRootsPem") {
            None => Vec::new(),
            Some(Value::Array(values)) => {
                if values.len() > limits.trust_anchors {
                    return Err(YamPdfError::new("INVALID_INPUT", op, format!("trustedRootsPem exceeds the {}-anchor limit", limits.trust_anchors)));
                }
                let mut total_bytes = 0usize;
                let mut anchors = Vec::with_capacity(values.len());
                for (index, value) in values.iter().enumerate() {
                    let pem = value.as_str().ok_or_else(|| {
                        YamPdfError::new("INVALID_INPUT", op, format!("trustedRootsPem[{index}] must be a PEM string"))
                    })?;
                    if pem.is_empty() || pem.len() > limits.trust_anchor_pem_bytes {
                        return Err(YamPdfError::new("INVALID_INPUT", op, format!("trustedRootsPem[{index}] exceeds the {}-byte limit", limits.trust_anchor_pem_bytes)));
                    }
                    total_bytes = total_bytes.checked_add(pem.len()).ok_or_else(|| {
                        YamPdfError::new("INVALID_INPUT", op, "trustedRootsPem exceeds the aggregate size limit")
                    })?;
                    if total_bytes > limits.aggregate_trust_anchor_pem_bytes {
                        return Err(YamPdfError::new("INVALID_INPUT", op, format!("trustedRootsPem exceeds the {}-byte aggregate limit", limits.aggregate_trust_anchor_pem_bytes)));
                    }
                    anchors.push(pem.as_bytes());
                }
                anchors
            }
            Some(_) => return Err(YamPdfError::new("INVALID_INPUT", op, "trustedRootsPem must be an array of PEM strings")),
        };
        let reports = verify_document_signatures(&pdf, &anchors)?;
        let signatures = reports.into_iter().map(|report| {
            let fingerprints = report.cms.signer_certificate_fingerprints.into_iter().map(|bytes| {
                bytes.iter().map(|byte| format!("{byte:02x}")).collect::<String>()
            }).collect::<Vec<_>>();
            json!({
                "signedRevisionBytes": report.signed_revision_bytes,
                "coversCurrentRevision": report.covers_current_revision,
                "cryptographicallyValid": report.cms.cryptographically_valid,
                "trustedChain": report.cms.trusted_chain,
                "signerCertificateFingerprintsSha256": fingerprints,
            })
        }).collect::<Vec<_>>();
        Ok(ok_json(&json!({"signatures": signatures})))
    }
}

#[cfg(feature = "pdf-signatures")]
fn open_signature_file(path: &str) -> std::io::Result<std::fs::File> {
    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NONBLOCK | libc::O_NOFOLLOW);
    }
    options.open(path)
}

fn encode_frame(header: &Value, payload: &[u8]) -> Vec<u8> {
    let h = serde_json::to_vec(header).unwrap();
    let mut out = Vec::with_capacity(4 + h.len() + payload.len());
    out.extend_from_slice(&(h.len() as u32).to_be_bytes());
    out.extend_from_slice(&h);
    out.extend_from_slice(payload);
    out
}

pub fn ok_pdf(pdf: &[u8]) -> Vec<u8> {
    encode_frame(&json!({"ok":true,"kind":"pdf","payloadLength":pdf.len()}), pdf)
}
pub fn ok_json(v: &Value) -> Vec<u8> {
    let p = serde_json::to_vec(v).unwrap();
    encode_frame(&json!({"ok":true,"kind":"json","payloadLength":p.len()}), &p)
}
pub fn err_frame(code: &str, operation: &str, message: &str) -> Vec<u8> {
    let msg: String = message.chars().take(500).collect();
    encode_frame(&json!({"ok":false,"code":code,"operation":operation,"message":msg}), &[])
}

/// A path that is not a string is a job the caller wrote WRONG.
///
/// The empty string is not a path: reading it answers RESOURCE_MISSING and
/// sends the caller looking for a file that was never named. The honest
/// answer is INVALID_INPUT, and it NAMES the field.
fn path_of(value: &Value, field: &str, op: &str) -> Result<String, YamPdfError> {
    match value.as_str() {
        Some(p) => Ok(p.to_string()),
        None => Err(YamPdfError::new(
            "INVALID_INPUT",
            op,
            format!("{field} must be a path (a string), not {}", kind_of(value)),
        )),
    }
}

/// A range, a margin or a gap that is not a string.
fn string_of(value: &Value, field: &str, op: &str) -> Result<String, YamPdfError> {
    match value.as_str() {
        Some(s) => Ok(s.to_string()),
        None => Err(YamPdfError::new(
            "INVALID_INPUT",
            op,
            format!("{field} must be a string, not {}", kind_of(value)),
        )),
    }
}

/// The kind of a value, for the refusal: the caller sees what it sent.
fn kind_of(value: &Value) -> &'static str {
    match value {
        Value::Null => "null",
        Value::Bool(_) => "a boolean",
        Value::Number(_) => "a number",
        Value::String(_) => "a string",
        Value::Array(_) => "an array",
        Value::Object(_) => "an object",
    }
}

fn err_of(e: &YamPdfError) -> Vec<u8> { err_frame(e.code, &e.operation, &e.message) }

fn inspection_json(info: InspectResult, catalog: Option<CatalogInspection>) -> Value {
    let boxes: Vec<Value> = info.boxes_mm.into_iter().map(|(w, h)| json!({"w":w,"h":h})).collect();
	let mut result = json!({"pages":info.pages,"boxesMm":boxes,"encrypted":info.encrypted});
	if let Some(catalog) = catalog {
		result["catalog"] = json!({"metadata":catalog.metadata,"formNames":catalog.form_names,"formNamesTruncated":catalog.form_names_truncated,"pageLabels":catalog.page_labels,"bookmarks":catalog.bookmarks.iter().map(|(title, page)| json!({"title":title,"page":page})).collect::<Vec<_>>(),"attachments":catalog.attachments});
	}
	result
}

#[cfg(feature = "pdf-signatures")]
fn read_signing_source(job: &Value, op: &str) -> Result<Vec<u8>, YamPdfError> {
    let inline = job.get("bytesBase64");
    if let Some(value) = inline {
        if job.get("inputs").is_some() {
            return Err(YamPdfError::new("INVALID_INPUT", op, "signPdf accepts either inputs or bytesBase64"));
        }
        let encoded = inline_pdf_text(value, "bytesBase64", op)?;
        let size = inline_pdf_size(encoded, "bytesBase64", op)?;
        if size > crate::contract::job_contract::signature_signing_limits().pdf_bytes {
            return Err(YamPdfError::new("INVALID_INPUT", op, "PDF exceeds the signature verification size limit"));
        }
        return decode_inline_pdf(encoded, "bytesBase64", op);
    }
    let inputs = job.get("inputs").and_then(Value::as_array).filter(|values| values.len() == 1)
        .ok_or_else(|| YamPdfError::new("INVALID_INPUT", op, "signPdf requires exactly one input path or bytesBase64"))?;
    let path = path_of(&inputs[0], "inputs[0]", op)?;
    if path.as_bytes().len() > crate::contract::job_contract::signature_signing_limits().path_bytes {
        return Err(YamPdfError::new("INVALID_INPUT", op, "inputs[0] exceeds the path byte limit"));
    }
    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NONBLOCK | libc::O_NOFOLLOW);
    }
    let file = options.open(&path).map_err(|_| YamPdfError::new("RESOURCE_MISSING", op, "could not open PDF input as a regular file"))?;
    let metadata = file.metadata().map_err(|_| YamPdfError::new("IO_ERROR", op, "could not inspect opened PDF input"))?;
    if !metadata.is_file() {
        return Err(YamPdfError::new("INVALID_INPUT", op, "inputs[0] must be a regular file"));
    }
    let max_pdf_bytes = crate::contract::job_contract::signature_signing_limits().pdf_bytes;
    if metadata.len() > max_pdf_bytes as u64 {
        return Err(YamPdfError::new("INVALID_INPUT", op, "PDF exceeds the signature verification size limit"));
    }
    let mut bytes = Vec::new();
    file.take(max_pdf_bytes as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| YamPdfError::new("IO_ERROR", op, "could not read PDF input"))?;
    if bytes.len() > max_pdf_bytes {
        return Err(YamPdfError::new("INVALID_INPUT", op, "PDF exceeds the signature verification size limit"));
    }
    Ok(bytes)
}

fn inline_pdf_size(encoded: &str, field: &str, op: &str) -> Result<usize, YamPdfError> {
    let padding = if encoded.ends_with("==") { 2 } else { usize::from(encoded.ends_with('=')) };
    if encoded.is_empty() || encoded.len() % 4 != 0 {
        return Err(YamPdfError::new("INVALID_INPUT", op, format!("{field} must be standard padded base64")));
    }
    let size = encoded.len() / 4 * 3 - padding;
    let (limits, _) = inline_pdf_limits();
    if size > limits.decoded_pdf_bytes {
        return Err(YamPdfError::new("INVALID_INPUT", op, format!("{field} exceeds decodedPdfBytes ({})", limits.decoded_pdf_bytes)));
    }
    Ok(size)
}

fn inline_pdf_text<'a>(value: &'a Value, field: &str, op: &str) -> Result<&'a str, YamPdfError> {
    value.as_str().ok_or_else(|| {
        YamPdfError::new("INVALID_INPUT", op, format!("{field} must be a base64 string"))
    })
}

fn decode_inline_pdf(encoded: &str, field: &str, op: &str) -> Result<Vec<u8>, YamPdfError> {
    STANDARD.decode(encoded).map_err(|_| {
        YamPdfError::new("INVALID_INPUT", op, format!("{field} must be standard padded base64"))
    })
}

fn merge_inline_pdfs(value: &Value, op: &str) -> Result<Vec<Vec<u8>>, YamPdfError> {
    let inputs = value.as_array().filter(|items| !items.is_empty()).ok_or_else(|| {
        YamPdfError::new("INVALID_INPUT", op, "inputsBase64 must be a non-empty array")
    })?;
    preflight_inline_pdfs(inputs.iter(), op)?
        .into_iter()
        .map(|(field, encoded)| decode_inline_pdf(encoded, &field, op))
        .collect()
}

fn preflight_inline_pdfs<'a>(
    inputs: impl ExactSizeIterator<Item = &'a Value>,
    op: &str,
) -> Result<Vec<(String, &'a str)>, YamPdfError> {
    let (limits, max_inputs) = inline_pdf_limits();
    if inputs.len() > max_inputs {
        return Err(YamPdfError::new("INVALID_INPUT", op, format!("inputsBase64[{max_inputs}] exceeds the {max_inputs}-input limit")));
    }
    let mut total = 0;
    let mut encoded_pdfs = Vec::with_capacity(inputs.len());
    for (index, input) in inputs.enumerate() {
        let field = format!("inputsBase64[{index}]");
        let encoded = inline_pdf_text(input, &field, op)?;
        total += inline_pdf_size(encoded, &field, op)?;
        if total > limits.aggregate_decoded_bytes {
            return Err(YamPdfError::new("INVALID_INPUT", op, format!("{field} exceeds aggregateDecodedBytes ({})", limits.aggregate_decoded_bytes)));
        }
        encoded_pdfs.push((field, encoded));
    }
    Ok(encoded_pdfs)
}

/// Dispatch an already-buffered job. Stdio applies the same byte ceiling before
/// reading a complete request into memory.
pub fn handle(line: &str, engine: Option<&ApprovedEngine>) -> Vec<u8> {
    handle_with_signers(line, engine, &SignerRegistry::empty())
}

/// Dispatch with aliases installed before worker startup by a trusted host.
pub fn handle_with_signers(
    line: &str,
    engine: Option<&ApprovedEngine>,
    signers: &SignerRegistry,
) -> Vec<u8> {
    handle_with_context(line, engine, signers, &AtomicBool::new(false))
}

/// Dispatch a worker job with a host-owned cooperative file-repeat signal.
pub fn handle_with_repeat_cancellation(
    line: &str,
    engine: Option<&ApprovedEngine>,
    cancel: &AtomicBool,
) -> Vec<u8> {
    handle_with_context(line, engine, &SignerRegistry::empty(), cancel)
}

fn handle_with_context(
    line: &str,
    engine: Option<&ApprovedEngine>,
    signers: &SignerRegistry,
    cancel: &AtomicBool,
) -> Vec<u8> {
    let dispatched_at = Instant::now();
    if line.len() > inline_pdf_limits().0.request_bytes {
        return err_frame("INVALID_INPUT", "worker", "requestBytes exceeds the worker request limit");
    }
    let job: Value = match serde_json::from_str(line) {
        Ok(v) => v,
        Err(_) => return err_frame("INVALID_INPUT", "worker", "request is not valid JSON"),
    };
    let op = job.get("operation").and_then(|v| v.as_str()).unwrap_or("unknown").to_string();
    // The contract version is the promise that the caller and the core
    // speak the same language. The render operations reach the planner,
    // which checks it; the operations that answer on their own must check
    // it too, or a client that speaks another version gets answers for
    // requests it does not understand.
    //
    // The SAVE is a TRANSPORT operation, not a job: it carries bytes and
    // a path, and it declares no version.
    if op != "save" {
        let version = job.get("contractVersion").and_then(|v| v.as_u64());
        if version != Some(CONTRACT_VERSION) {
            return err_frame(
                "INVALID_INPUT",
                &op,
                &format!(
                    "contractVersion must be {CONTRACT_VERSION} (contract v{CONTRACT_VERSION}), the job says {version:?}"
                ),
            );
        }
    }
    let result: Result<Vec<u8>, YamPdfError> = (|| {
        if op != "signPdf"
            && ["signatureKind", "signerAlias", "certifierAlias"].iter().any(|field| job.get(field).is_some())
        {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "signing fields require signPdf"));
        }
        if op != "merge" && job.get("inputsBase64").is_some() {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "inputsBase64 is only valid for merge"));
        }
        let include_metrics = match job.get("includeMergeMetrics") {
            None => false,
            Some(Value::Bool(value))
                if op == "merge"
                    && job.get("inputsBase64").is_some()
                    && job.get("includeInspection").and_then(Value::as_bool) == Some(true) => *value,
            Some(Value::Bool(_)) => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeMergeMetrics requires binary merge with includeInspection true")),
            Some(_) => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeMergeMetrics must be a boolean")),
        };
        if op != "merge" && job.get("includeInspection").is_some() {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "includeInspection is only valid for binary merge"));
        }
        let include_catalog = match job.get("includeCatalog") {
            None => false,
            Some(Value::Bool(value)) if op == "inspect" => *value,
            Some(Value::Bool(_)) => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeCatalog is only valid for inspect")),
            Some(_) => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeCatalog must be a boolean")),
        };
        let include_image_evidence = match job.get("includeImageEvidence") {
            None => false,
            Some(Value::Bool(value)) if matches!(op.as_str(), "render" | "renderBatch" | "repeat") => *value,
            Some(Value::Bool(_)) => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeImageEvidence requires a render operation")),
            Some(_) => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeImageEvidence must be a boolean")),
        };
        if op != "inspect" && op != "verifySignatures" && op != "signPdf" && op != "save" && job.get("bytesBase64").is_some() {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "bytesBase64 is only valid for inspect, verifySignatures, signPdf and save"));
        }
        if op != "verifySignatures" && op != "signPdf" && job.get("trustedRootsPem").is_some() {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "trustedRootsPem is only valid for verifySignatures"));
        }
        if op == bulk_merge_request::OPERATION {
            return Ok(ok_json(&bulk_merge_request::execute(&job)?));
        }
        if job.get("includeFileMergeReceipt").is_some() {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "includeFileMergeReceipt requires mergeFiles"));
        }
        if job.get("filePaths").is_some()
            || (!matches!(op.as_str(), "signPdf" | "repeat") && job.get("outputPath").is_some())
            || (op != "repeat" && job.get("deadlineMs").is_some())
        {
            return Err(YamPdfError::new("INVALID_INPUT", &op, "file merge fields require mergeFiles"));
        }
        if op == "capabilities" {
            let mut catalog = capability_catalog()?;
            if let Some(operations) = catalog.get_mut("operations").and_then(Value::as_array_mut) {
                for operation in operations {
                    if operation.get("id").and_then(Value::as_str) == Some("signPdf") {
                        operation["available"] = Value::Bool(cfg!(feature = "pdf-signatures") && !signers.is_empty());
                    }
                }
            }
            return Ok(ok_json(&catalog));
        }
        if op == "verifySignatures" {
            return verify_signatures_job(&job, &op);
        }
        let file_repeat = if op == "repeat" {
            if job["repeat"].get("data").is_some() {
                return Err(YamPdfError::new("UNSUPPORTED_CAPABILITY", &op, "host callbacks cannot cross the worker transport; expand to renderBatch in the binding"));
            }
            match file_repeat_request(&job)? {
                Some(request) => {
                    if include_image_evidence {
                        return Err(YamPdfError::new("INVALID_INPUT", &op, "includeImageEvidence requires byte-returning repeat"));
                    }
                    let deadline = dispatched_at.checked_add(request.timeout).ok_or_else(|| {
                        YamPdfError::new("INVALID_INPUT", &op, "deadlineMs is outside the supported clock range")
                    })?;
                    file_repeat_remaining(deadline, cancel)?;
                    Some((request, deadline))
                }
                None => None,
            }
        } else {
            None
        };
        if op == "inspect" {
            let inline = job.get("bytesBase64");
            let bytes = if let Some(value) = inline {
                if job.get("inputs").is_some() {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, "inspect accepts either inputs or bytesBase64"));
                }
                let encoded = inline_pdf_text(value, "bytesBase64", &op)?;
                inline_pdf_size(encoded, "bytesBase64", &op)?;
                decode_inline_pdf(encoded, "bytesBase64", &op)?
            } else {
                let inputs = job.get("inputs").and_then(|v| v.as_array());
                let Some(inputs) = inputs.filter(|a| a.len() == 1) else {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, "inspect requires exactly one input path"));
                };
                let path = path_of(&inputs[0], "inputs[0]", &op)?;
                std::fs::read(&path).map_err(|_| YamPdfError::new("RESOURCE_MISSING", &op, format!("pdf not found: {path}")))?
            };
			let (info, catalog) = if include_catalog { let result = inspect_catalog(&bytes, &op)?; (result.inspection, Some(result.catalog)) } else { (inspect(&bytes, &op)?, None) };
            if inline.is_some() && info.encrypted {
                return Err(YamPdfError::new("PDF_INVALID", &op, "bytesBase64 PDF is encrypted"));
            }
			return Ok(ok_json(&inspection_json(info, catalog)));
        }
        if op == "signPdf" {
            const FIELDS: &[&str] = &[
                "contractVersion", "operation", "signatureKind", "signerAlias",
                "certifierAlias", "inputs", "bytesBase64", "outputPath", "overwrite",
            ];
            if job.as_object().is_some_and(|fields| fields.keys().any(|field| !FIELDS.contains(&field.as_str()))) {
                return Err(YamPdfError::new("INVALID_INPUT", &op, "signPdf contains unsupported fields"));
            }
            #[cfg(not(feature = "pdf-signatures"))]
            return Err(YamPdfError::new("UNSUPPORTED_CAPABILITY", &op, "PDF signing requires an authorized pdf-signatures signer registry"));
            #[cfg(feature = "pdf-signatures")]
            {
                if signers.is_empty() {
                    return Err(YamPdfError::new("UNSUPPORTED_CAPABILITY", &op, "this worker has no authorized signer aliases"));
                }
                let signature_kind = job.get("signatureKind").and_then(Value::as_str)
                    .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "signatureKind must be certification or approval"))?;
                if !matches!(signature_kind, "certification" | "approval") {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, "signatureKind must be certification or approval"));
                }
                let signer_alias = job.get("signerAlias").and_then(Value::as_str)
                    .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "signerAlias must name an authorized alias"))?;
                if !signers.contains_alias(signer_alias) {
                    return Err(YamPdfError::new("SECURITY_POLICY", &op, "signer alias is not authorized"));
                }
                let certifier_alias = if signature_kind == "approval" {
                    let alias = job.get("certifierAlias").and_then(Value::as_str)
                        .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "approval requires certifierAlias"))?;
                    if !signers.contains_alias(alias) {
                        return Err(YamPdfError::new("SECURITY_POLICY", &op, "certifier alias is not authorized"));
                    }
                    Some(alias)
                } else {
                    if job.get("certifierAlias").is_some() {
                        return Err(YamPdfError::new("INVALID_INPUT", &op, "certifierAlias is only valid for approval"));
                    }
                    None
                };
                let destination = job.get("outputPath").map(|value| path_of(value, "outputPath", &op)).transpose()?;
                if destination.as_ref().is_some_and(String::is_empty) {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, "outputPath must be a non-empty path"));
                }
                let overwrite = match job.get("overwrite") {
                    Some(Value::Bool(value)) => *value,
                    None => false,
                    _ => return Err(YamPdfError::new("INVALID_INPUT", &op, "overwrite must be a boolean")),
                };
                if destination.is_none() && job.get("overwrite").is_some() {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, "overwrite requires outputPath"));
                }
                let pdf = read_signing_source(&job, &op)?;
                let signed = match signature_kind {
                    "certification" => signers.certify(signer_alias, &pdf)?,
                    "approval" => signers.approve(signer_alias, certifier_alias.expect("validated for approval"), &pdf)?,
                    _ => unreachable!(),
                };
                if let Some(output_path) = destination {
                    signed.save(&output_path, &crate::io::save_service::SaveOptions { overwrite })?;
                }
                return Ok(ok_pdf(signed.as_bytes()));
            }
        }
        if op == "merge" {
            if let Some(value) = job.get("inputsBase64") {
                if job.get("inputs").is_some() {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, "merge accepts either inputs or inputsBase64"));
                }
                let include_inspection = match job.get("includeInspection") {
                    Some(Value::Bool(value)) => *value,
                    None => false,
                    _ => return Err(YamPdfError::new("INVALID_INPUT", &op, "includeInspection must be a boolean")),
                };
                let merged = merge_inline_bytes(&merge_inline_pdfs(value, &op)?, include_inspection, include_metrics, &op)?;
                let mut frames = ok_pdf(&merged.pdf);
                if let Some(info) = merged.inspection {
                    let mut inspection = inspection_json(info, None);
                    if let Some(metrics) = merged.metrics {
                        inspection["mergeMetrics"] = json!(metrics);
                        inspection["mergeMetrics"]["requestBytes"] = json!(line.len());
                    }
                    frames.extend_from_slice(&ok_json(&inspection));
                }
                return Ok(frames);
            }
            if job.get("includeInspection").is_some() {
                return Err(YamPdfError::new("INVALID_INPUT", &op, "includeInspection requires inputsBase64"));
            }
            let inputs = job.get("inputs").and_then(|v| v.as_array()).filter(|a| !a.is_empty())
                .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "merge requires inputs"))?;
            let mut bufs = Vec::new();
            for (i, v) in inputs.iter().enumerate() {
                let p = path_of(v, &format!("inputs[{i}]"), &op)?;
                let name = p.clone();
                bufs.push(std::fs::read(&p).map_err(|_| YamPdfError::new("RESOURCE_MISSING", &op, format!("pdf not found: {name} (input {i})")))?);
            }
            return Ok(ok_pdf(&merge(&bufs, &op)?));
        }
        if op == "split" {
            let inputs = job.get("inputs").and_then(|v| v.as_array()).filter(|a| a.len() == 1)
                .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "split requires one input and ranges"))?;
            let ranges: Vec<String> = job.get("ranges").and_then(|v| v.as_array())
                .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "split requires one input and ranges"))?
                .iter().map(|v| string_of(v, "ranges", &op)).collect::<Result<Vec<_>, _>>()?;
            let p = path_of(&inputs[0], "inputs[0]", &op)?;
            let bytes = std::fs::read(&p).map_err(|_| YamPdfError::new("RESOURCE_MISSING", &op, format!("pdf not found: {p}")))?;
            let parts = split(&bytes, &ranges, &op)?;
            let mut out = Vec::new();
            for part in parts { out.extend_from_slice(&ok_pdf(&part)); }
            return Ok(out);
        }
        if op == "arrangePages" {
            let limits = page_arrangement_limits();
            let merge_limits = super::bulk_merge_request::native_limits(limits.inputs);
            let max_path_bytes = super::bulk_merge_request::max_input_path_bytes();
            let inputs = job.get("inputs").and_then(Value::as_array).filter(|items| !items.is_empty() && items.len() <= limits.inputs)
                .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "arrangePages requires input paths"))?;
            let selections = job.get("selections").and_then(Value::as_array)
                .filter(|items| !items.is_empty() && items.len() <= limits.selections)
                .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, format!(
                    "arrangePages requires 1 to {} selections", limits.selections
                )))?;
            let interleaved = match job.get("selectionOrder") {
                None => false,
                Some(Value::String(order)) if order == "sequential" => false,
                Some(Value::String(order)) if order == "interleaved" => true,
                _ => return Err(YamPdfError::new("INVALID_INPUT", &op, "selectionOrder must be sequential or interleaved")),
            };
            let discard_tagged_structure = match job.get("discardTaggedStructure") {
                None => false,
                Some(Value::Bool(value)) => *value,
                _ => return Err(YamPdfError::new("INVALID_INPUT", &op, "discardTaggedStructure must be a boolean")),
            };
            let mut parsed = Vec::with_capacity(selections.len());
            for (index, value) in selections.iter().enumerate() {
                let field = |name: &str| format!("selections[{index}].{name}");
                let source_index = value.get("sourceIndex").and_then(Value::as_u64)
                    .and_then(|value| usize::try_from(value).ok())
                    .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, format!("{} must be a non-negative integer", field("sourceIndex"))))?;
                let from = value.get("from").and_then(Value::as_u64)
                    .and_then(|value| usize::try_from(value).ok())
                    .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, format!("{} must be a positive 1-based integer", field("from"))))?;
                let to = match value.get("to") {
                    None => None,
                    Some(value) => Some(value.as_u64().and_then(|value| usize::try_from(value).ok())
                        .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, format!("{} must be a positive 1-based integer", field("to"))))?),
                };
                let parity = match value.get("parity").map(Value::as_str) {
                    None | Some(Some("all")) => PageParity::All,
                    Some(Some("odd")) => PageParity::Odd,
                    Some(Some("even")) => PageParity::Even,
                    _ => return Err(YamPdfError::new("INVALID_INPUT", &op, format!("{} must be all, odd, or even", field("parity")))),
                };
                let reverse = match value.get("reverse") {
                    None => false,
                    Some(Value::Bool(value)) => *value,
                    _ => return Err(YamPdfError::new("INVALID_INPUT", &op, format!("{} must be a boolean", field("reverse")))),
                };
                let rotation_degrees = match value.get("rotation") {
                    None => 0,
                    Some(value) => value.as_u64().and_then(|value| u16::try_from(value).ok())
                        .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, format!("{} must be 0, 90, 180, or 270", field("rotation"))))?,
                };
                parsed.push(PageSelection { source_index, from, to, parity, reverse, rotation_degrees });
            }
            for (selection_index, selection) in parsed.iter().enumerate() {
                if selection.source_index >= inputs.len() {
                    return Err(YamPdfError::new(
                        "INVALID_INPUT",
                        &op,
                        format!("selections[{selection_index}].sourceIndex must reference one of the {} inputs", inputs.len()),
                    ));
                }
            }
            let mut buffers = Vec::with_capacity(inputs.len());
            let mut unique_paths = std::collections::HashMap::<String, usize>::new();
            let mut source_index_map = Vec::with_capacity(inputs.len());
            let mut total_input_bytes = 0usize;
            for (index, value) in inputs.iter().enumerate() {
                let path = path_of(value, &format!("inputs[{index}]"), &op)?;
                if path.is_empty() || path.as_bytes().len() > max_path_bytes || path.contains('\0') {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, format!(
                        "inputs[{index}] is empty or exceeds the {}-byte path limit", max_path_bytes
                    )));
                }
                if let Some(unique_index) = unique_paths.get(&path) {
                    source_index_map.push(*unique_index);
                    continue;
                }
                let mut options = std::fs::OpenOptions::new();
                options.read(true);
                #[cfg(unix)]
                {
                    use std::os::unix::fs::OpenOptionsExt;
                    options.custom_flags(libc::O_NONBLOCK);
                }
                let file = options.open(&path).map_err(|_| YamPdfError::new(
                    "RESOURCE_MISSING", &op, format!("pdf not found: {path} (input {index})"),
                ))?;
                let metadata = file.metadata().map_err(|_| YamPdfError::new(
                    "IO_ERROR", &op, format!("could not inspect input {index}"),
                ))?;
                if !metadata.is_file() {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, format!("inputs[{index}] must be a regular file")));
                }
                if metadata.len() > merge_limits.max_input_file_bytes {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, format!(
                        "input {index} exceeds the {}-byte file limit", merge_limits.max_input_file_bytes
                    )));
                }
                total_input_bytes = total_input_bytes.checked_add(metadata.len() as usize).ok_or_else(|| {
                    YamPdfError::new("INVALID_INPUT", &op, "arrangePages input byte count overflow")
                })?;
                if total_input_bytes > inline_pdf_limits().0.aggregate_decoded_bytes {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, format!(
                        "arrangePages inputs exceed the {}-byte aggregate decoded PDF limit", inline_pdf_limits().0.aggregate_decoded_bytes
                    )));
                }
                let mut bytes = Vec::with_capacity(metadata.len() as usize);
                file.take(merge_limits.max_input_file_bytes + 1).read_to_end(&mut bytes).map_err(|_| YamPdfError::new(
                    "IO_ERROR", &op, format!("could not read input {index}"),
                ))?;
                if bytes.len() as u64 > merge_limits.max_input_file_bytes {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, format!(
                        "input {index} exceeds the {}-byte file limit", merge_limits.max_input_file_bytes
                    )));
                }
                total_input_bytes = total_input_bytes
                    .saturating_sub(metadata.len() as usize)
                    .checked_add(bytes.len())
                    .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "arrangePages input byte count overflow"))?;
                if total_input_bytes > inline_pdf_limits().0.aggregate_decoded_bytes {
                    return Err(YamPdfError::new("INVALID_INPUT", &op, format!(
                        "arrangePages inputs exceed the {}-byte aggregate decoded PDF limit", inline_pdf_limits().0.aggregate_decoded_bytes
                    )));
                }
                buffers.push(bytes);
                let unique_index = buffers.len() - 1;
                unique_paths.insert(path, unique_index);
                source_index_map.push(unique_index);
            }
            for selection in &mut parsed {
                selection.source_index = *source_index_map.get(selection.source_index).ok_or_else(|| {
                    YamPdfError::new("INVALID_INPUT", &op, "selection sourceIndex is outside the input list")
                })?;
            }
            return Ok(ok_pdf(&arrange_pages_in_order(&buffers, &parsed, merge_limits, discard_tagged_structure, interleaved, &op)?));
        }
        if op == "compose" {
            let inputs = job.get("inputs").and_then(|v| v.as_array()).filter(|a| !a.is_empty())
                .ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "compose requires inputs"))?;
            let sheet = job.get("sheet").ok_or_else(|| YamPdfError::new("INVALID_INPUT", &op, "compose requires a sheet"))?;
            let sheet_pt = crate::pdf::compose_service::sheet_to_pt(sheet)?;
            let margin_pt = match job.get("margin") { Some(v) => crate::contract::job_contract::length_to_mm(&string_of(v, "margin", &op)?)? * 72.0 / 25.4, None => 0.0 };
            let gap_pt = match job.get("gap") { Some(v) => crate::contract::job_contract::length_to_mm(&string_of(v, "gap", &op)?)? * 72.0 / 25.4, None => 0.0 };
            let mut bufs = Vec::new();
            for (i, v) in inputs.iter().enumerate() {
                let p = v.as_str().unwrap_or("");
                bufs.push(std::fs::read(p).map_err(|_| YamPdfError::new("RESOURCE_MISSING", &op, format!("pdf not found: {p} (input {i})")))?);
            }
            let res = crate::pdf::compose_service::compose(&bufs, &crate::pdf::compose_service::ComposeOptions { sheet_pt, margin_pt, gap_pt }, &op)?;
            return Ok(ok_pdf(&res.pdf));
        }
        if op == "save" {
            // The save is a TRANSPORT operation, not a job: it takes bytes and
            // a path. It calls the CORE's save, so there is one implementation
            // of the atomic, no-overwrite guarantee in the whole project.
            //
            // The bytes travel base64-encoded in the job line: the worker's
            // input is JSON lines, and a PDF as a JSON array of numbers would
            // cost more than the document itself.
            let path = job.get("path").and_then(|v| v.as_str()).unwrap_or("");
            if path.is_empty() {
                return Err(YamPdfError::new("INVALID_INPUT", &op, "save requires a path"));
            }
            let overwrite = super::overwrite_flag(&job, &op)?;
            let encoded = job.get("bytesBase64").and_then(|v| v.as_str()).ok_or_else(|| {
                YamPdfError::new("INVALID_INPUT", &op, "save requires the bytes to write (bytesBase64)")
            })?;
            let buf = STANDARD.decode(encoded).map_err(|e| {
                YamPdfError::new("INVALID_INPUT", &op, format!("save received bytes that are not base64: {e}"))
            })?;
            let saved = crate::io::save_service::save(&buf, path, &crate::io::save_service::SaveOptions { overwrite })?;
            return Ok(ok_json(&json!({"path": saved.to_string_lossy()})));
        }
        if op == "render" || op == "renderBatch" || op == "repeat" {
            // The engine is resolved HERE, when the job asks for it. A save,
            // a merge or an inspection must not pay for the verification of
            // a 216 MB binary, and an engine that cannot be proven must not
            // block the operations that do not need it.
            let resolved = match engine {
                Some(engine) => engine.clone(),
                None => {
                    crate::engine::engine_service::ensure_engine_with_source("pinned")
                        .map_err(|e| YamPdfError::new(e.code, &op, e.message))?
                }
            };
            let opts = PlannerOptions { chrome: Some(resolved), recycle_every: None };
            if let Some((request, deadline)) = file_repeat {
                let copies = request.count;
                let result = execute_file_repeat(request, deadline, cancel, &opts)?;
                return Ok(ok_json(&json!({
                    "path": result.path.to_string_lossy(),
                    "copies": copies,
                    "pages": result.pages,
                    "byteLength": result.output_bytes,
                    "sourceBoxesMm": result.source_boxes_mm.iter().map(|run| json!({
                        "width": run.width_mm,
                        "height": run.height_mm,
                        "pages": run.pages,
                    })).collect::<Vec<_>>(),
                    "sourceBoxesComplete": result.source_boxes_complete,
                })));
            }
            if include_image_evidence {
                let (pdf, mut evidence) = crate::render::planner_service::execute_with_image_evidence(&job, &opts)?;
                let encoded = serde_json::to_vec(&evidence).map_err(|_| YamPdfError::new("IO_ERROR", &op, "image evidence serialization failed"))?;
                if encoded.len() > image_evidence_limits().metadata_bytes {
                    evidence = json!({"schemaVersion":1,"available":false,"reason":"metadataLimit"});
                }
                let mut frames = ok_pdf(&pdf);
                frames.extend_from_slice(&ok_json(&evidence));
                return Ok(frames);
            }
            return Ok(ok_pdf(&execute(&job, &opts)?));
        }
        let opts = PlannerOptions { chrome: engine.cloned(), recycle_every: None };
        Ok(ok_pdf(&execute(&job, &opts)?))
    })();
    match result {
        Ok(frame) => frame,
        Err(e) => err_of(&e),
    }
}

#[cfg(test)]
fn exchange(input: &mut impl BufRead, output: &mut impl Write, request_limit: usize) -> std::io::Result<()> {
    exchange_with_signers(input, output, request_limit, &SignerRegistry::empty())
}

fn exchange_with_signers(
    input: &mut impl BufRead,
    output: &mut impl Write,
    request_limit: usize,
    signers: &SignerRegistry,
) -> std::io::Result<()> {
    let mut line = Vec::new();
    loop {
        line.clear();
        // Two additional bytes distinguish the limit itself from a CRLF terminator.
        if input.take((request_limit + 2) as u64).read_until(b'\n', &mut line)? == 0 {
            return Ok(());
        }
        let terminated = line.last() == Some(&b'\n');
        let contents = if terminated {
            let contents = &line[..line.len() - 1];
            contents.strip_suffix(b"\r").unwrap_or(contents)
        } else {
            line.as_slice()
        };
        if contents.len() > request_limit {
            output.write_all(&err_frame("INVALID_INPUT", "worker", "requestBytes exceeds the worker request limit"))?;
            return output.flush();
        }
        let frame = match std::str::from_utf8(contents) {
            Ok(text) if text.trim().is_empty() => continue,
            Ok(text) => handle_with_signers(text, None, signers),
            Err(_) => err_frame("INVALID_INPUT", "worker", "request must be valid UTF-8"),
        };
        output.write_all(&frame)?;
        output.flush()?;
    }
}

/// Read bounded lines and emit complete response frames.
pub fn run() -> ! {
    run_with_signers(SignerRegistry::empty())
}

/// Run a worker with aliases prepared by a trusted embedding application.
/// The bundled binary deliberately calls [`run`] and therefore has no signers.
pub fn run_with_signers(signers: SignerRegistry) -> ! {
    // The engine is NOT resolved here. It is resolved by the job that needs
    // it, through the trust boundary: the managed cache is VERIFIED against
    // its activation record before it is handed to the renderer, and only
    // the operator's explicit override (YAMPDF_ENGINE / YAMPDF_CHROME)
    // travels as an override.
    //
    // Resolving it at startup was wrong twice: a worker that only saves or
    // merges paid for the verification of a 216 MB binary it never ran, and
    // an engine that could not be proven refused EVERY job — including the
    // ones that do not need Chromium at all.
    let _ = exchange_with_signers(
        &mut std::io::stdin().lock(),
        &mut std::io::stdout().lock(),
        inline_pdf_limits().0.request_bytes,
        &signers,
    );
    std::process::exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stdin_respects_the_request_limit_before_dispatch_and_accepts_crlf() {
        let job = br#"{"contractVersion":0,"operation":"capabilities"}"#;
        let mut line = [job.as_slice(), b"\r\n"].concat();
        let mut output = Vec::new();
        exchange(&mut line.as_slice(), &mut output, job.len()).unwrap();
        assert_eq!(output, handle(std::str::from_utf8(job).unwrap(), None));

        line.insert(job.len(), b' ');
        line.extend_from_slice(job);
        output.clear();
        exchange(&mut line.as_slice(), &mut output, job.len()).unwrap();
        assert_eq!(output, err_frame("INVALID_INPUT", "worker", "requestBytes exceeds the worker request limit"));
    }

    #[test]
    fn base64_preflights_the_exact_decoded_size_without_decoding() {
        let decoded_limit = inline_pdf_limits().0.decoded_pdf_bytes;
        let mut boundary = "A".repeat(decoded_limit.div_ceil(3) * 4);
        boundary.replace_range(boundary.len() - 1.., "=");
        assert_eq!(inline_pdf_size(&boundary, "inputsBase64[0]", "merge").unwrap(), decoded_limit);
        boundary.replace_range(boundary.len() - 1.., "A");
        let refusal = inline_pdf_size(&boundary, "inputsBase64[0]", "merge").unwrap_err();
        assert_eq!(refusal.code, "INVALID_INPUT");
        assert!(refusal.message.contains("inputsBase64[0] exceeds decodedPdfBytes"));
    }

    #[test]
    fn aggregate_preflight_refuses_the_triggering_index_before_decoding() {
        // JSON Value owns each string. Use the same borrowed input for each
        // position to prove the real limit without allocating several PDFs.
        let limits = inline_pdf_limits().0;
        let mut item = "A".repeat(limits.decoded_pdf_bytes.div_ceil(3) * 4);
        item.replace_range(item.len() - 1.., "=");
        let item = Value::String(item);
        let fits = limits.aggregate_decoded_bytes / limits.decoded_pdf_bytes;
        let exact = preflight_inline_pdfs(std::iter::repeat_n(&item, fits), "merge").unwrap();
        assert_eq!(exact.len(), fits);
        let refusal = preflight_inline_pdfs(std::iter::repeat_n(&item, fits + 1), "merge").unwrap_err();
        assert_eq!(refusal.code, "INVALID_INPUT");
        assert!(refusal.message.contains(&format!("inputsBase64[{fits}] exceeds aggregateDecodedBytes")));
    }
}
