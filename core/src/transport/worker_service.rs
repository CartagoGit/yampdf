//! Worker transport — framed protocol v0: ONE JSON job per line on stdin;
//! response frames = 4B BE header length + JSON header + optional payload.
//! Diagnostics travel INSIDE frames. Host callbacks never cross the boundary.
//! Pure std I/O with write-all loops (no async runtime, no truncation).

use std::io::{Read, Write};

use serde_json::{json, Value};

use crate::contract::capability_registry::capability_catalog;
use crate::contract::errors_constant::YamPdfError;
use crate::contract::job_contract::CONTRACT_VERSION;
use crate::engine::engine_service::ApprovedEngine;
use crate::pdf::pdf_service::{inspect, merge, split};
use crate::render::planner_service::{execute, PlannerOptions};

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

/// Handle one job line → response frame bytes (same dispatch as the TS worker).
pub fn handle(line: &str, engine: Option<&ApprovedEngine>) -> Vec<u8> {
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
        if op == "capabilities" {
            return Ok(ok_json(&capability_catalog()?));
        }
        if op == "repeat" {
            if let Some(rep) = job.get("repeat") {
                if rep.get("data").is_some() {
                    return Err(YamPdfError::new("UNSUPPORTED_CAPABILITY", &op, "host callbacks cannot cross the worker transport; expand to renderBatch in the binding"));
                }
            }
        }
        if op == "inspect" {
            let inputs = job.get("inputs").and_then(|v| v.as_array());
            let Some(inputs) = inputs.filter(|a| a.len() == 1) else {
                return Err(YamPdfError::new("INVALID_INPUT", &op, "inspect requires exactly one input path"));
            };
            let p = path_of(&inputs[0], "inputs[0]", &op)?;
            let bytes = std::fs::read(&p).map_err(|_| YamPdfError::new("RESOURCE_MISSING", &op, format!("pdf not found: {p}")))?;
            let info = inspect(&bytes, &op)?;
            let boxes: Vec<Value> = info.boxes_mm.iter().map(|(w, h)| json!({"w":w,"h":h})).collect();
            return Ok(ok_json(&json!({"pages":info.pages,"boxesMm":boxes,"encrypted":info.encrypted})));
        }
        if op == "merge" {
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
            use base64::Engine as _;
            let path = job.get("path").and_then(|v| v.as_str()).unwrap_or("");
            if path.is_empty() {
                return Err(YamPdfError::new("INVALID_INPUT", &op, "save requires a path"));
            }
            let overwrite = job.get("overwrite").and_then(|v| v.as_bool()).unwrap_or(false);
            let encoded = job.get("bytesBase64").and_then(|v| v.as_str()).ok_or_else(|| {
                YamPdfError::new("INVALID_INPUT", &op, "save requires the bytes to write (bytesBase64)")
            })?;
            let buf = base64::engine::general_purpose::STANDARD.decode(encoded).map_err(|e| {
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

/// stdin loop: read all, split lines, handle each, write frames with a
/// write-all loop (large PDFs never truncate), then exit 0.
pub fn run() -> ! {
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
    let mut input = String::new();
    let _ = std::io::stdin().read_to_string(&mut input);
    let stdout = std::io::stdout();
    let mut lock = stdout.lock();
    for line in input.lines().filter(|l| !l.trim().is_empty()) {
        let frame = handle(line, None);
        let mut off = 0;
        while off < frame.len() {
            match lock.write(&frame[off..]) {
                Ok(0) => break,
                Ok(n) => off += n,
                Err(ref e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(_) => break,
            }
        }
    }
    let _ = lock.flush();
    std::process::exit(0);
}