//! Planner — execute(): render / renderBatch / repeat-count / compose,
//! ONE recycled engine session per job (recycleEvery honored), concatenation
//! through the PDF backend (no browser per item), styles through the real
//! Sass compiler, cleanup guaranteed on success/error/timeout.

use std::path::PathBuf;

use serde_json::Value;

use crate::contract::errors_constant::{YamPdfError, CANCELLED, INVALID_INPUT, IO_ERROR};
use crate::contract::job_contract::{validate_job, Job, RenderJob};
use crate::engine::engine_service::ApprovedEngine;
use crate::pdf::pdf_service::{interleave, merge, optimize_rendered_pdf_with_policy};
use crate::render::render_service::{render_options, stage_html, staging_dir, RenderSession};
use crate::styles::styles_service::compile_styles;

const DEFAULT_RECYCLE: u64 = 250;

pub struct PlannerOptions {
    /// The engine the renderer may run, when the caller already approved one.
    ///
    /// The type is `ApprovedEngine`, not a path: a bare path would let any
    /// caller hand the renderer an unverified binary.
    pub chrome: Option<ApprovedEngine>,
    pub recycle_every: Option<u64>,
}

impl Default for PlannerOptions {
    fn default() -> Self { Self { chrome: None, recycle_every: None } }
}

/// Stage a validated doc's HTML with its COMPILED styles (Sass via toolbox).
fn stage_doc(doc: &RenderJob, staging: &PathBuf) -> Result<PathBuf, YamPdfError> {
    // compile styles first (stable COMPILE_FAILED before any engine work)
    let compiled = if doc.styles.is_empty() { String::new() } else { compile_styles(&doc.styles, doc.base_dir.as_deref())? };
    // reuse render_service staging but inject compiled css: build a css-only
    // shadow job so stage_html never sees scss (already compiled here).
    let shadow = RenderJob {
        styles: if compiled.is_empty() { vec![] } else { vec![crate::contract::job_contract::StyleSpec { kind: "css".into(), content: Some(compiled), file: None }] },
        ..doc.clone()
    };
    stage_html(&shadow, staging)
}

/// Execute a validated neutral job JSON → PDF bytes.
pub fn execute_json(job_json: &str, opts: &PlannerOptions) -> Result<Vec<u8>, YamPdfError> {
    let input: Value = serde_json::from_str(job_json)
        .map_err(|e| YamPdfError::new(crate::contract::errors_constant::INVALID_INPUT, "render", format!("bad job json: {e}")))?;
    execute(&input, opts)
}

/// Execute a validated neutral job → PDF bytes (full planner semantics).
pub fn execute(input: &Value, opts: &PlannerOptions) -> Result<Vec<u8>, YamPdfError> {
    let job = validate_job(input)?;
    let recycle = input.get("recycleEvery").and_then(|v| v.as_u64())
        .or(opts.recycle_every)
        .unwrap_or(DEFAULT_RECYCLE);
    match job {
        Job::Render(doc) => {
            let policy = doc.image_optimization.clone();
            let parts = run_documents(&[doc], recycle, opts)?;
            optimize_rendered_pdf_with_policy(&parts.into_iter().next().unwrap(), &policy, "render")
        }
        Job::Batch(docs) => {
            let parts = run_documents(&docs, recycle, opts)?;
            let parts = parts.into_iter().zip(&docs).map(|(bytes, doc)| {
                optimize_rendered_pdf_with_policy(&bytes, &doc.image_optimization, "renderBatch")
            }).collect::<Result<Vec<_>, _>>()?;
            let rendered = if input.get("repeatOrder").and_then(|value| value.as_str()) == Some("interleaved") {
                interleave(&parts, "renderBatch")?
            } else {
                concat(parts)?
            };
            Ok(rendered)
        }
        Job::Compose(cj) => {
            let inputs = cj.get("inputs").and_then(|v| v.as_array()).unwrap();
            let mut bufs = Vec::new();
            for (i, v) in inputs.iter().enumerate() {
                let p = v.as_str().unwrap_or("");
                bufs.push(std::fs::read(p).map_err(|_| YamPdfError::new(crate::contract::errors_constant::RESOURCE_MISSING, "compose", format!("pdf not found: {p} (input {i})")))?);
            }
            let sheet_pt = crate::pdf::compose_service::sheet_to_pt(cj.get("sheet").unwrap())?;
            let margin_pt = match cj.get("margin") { Some(v) => crate::contract::job_contract::length_to_mm(v.as_str().unwrap_or(""))? * 72.0 / 25.4, None => 0.0 };
            let gap_pt = match cj.get("gap") { Some(v) => crate::contract::job_contract::length_to_mm(v.as_str().unwrap_or(""))? * 72.0 / 25.4, None => 0.0 };
            let res = crate::pdf::compose_service::compose(&bufs, &crate::pdf::compose_service::ComposeOptions { sheet_pt, margin_pt, gap_pt }, "compose")?;
            Ok(res.pdf)
        }
        Job::RepeatCount { source, count } => {
            let source_policy = source.image_optimization.clone();
            // identical source: render ONCE, duplicate via the PDF backend —
            // no per-item engine work (roadmap: repeat idéntico sin browser).
            //
            // The document is repeated, not the BYTES: the core's repeat
            // imports the body once and gives every page its own page
            // dictionary that points at it. Cloning the rendered bytes once
            // per page would ask for the whole document count times.
            //
            // The count is bounded: every page is a dictionary, and a job
            // that asks for ten billion of them would ask for ten billion
            // dictionaries. The bound is on the TOTAL number of pages: the
            // pages of the document multiplied by the count. The count is
            // checked on its own FIRST, so that an absurd count is refused
            // before the render, and the total is checked after it, because
            // only the document knows how many pages it has.
            const MAX_REPEAT_PAGES: u64 = crate::pdf::pdf_service::MAX_REPEAT_PAGES as u64;
            if count > MAX_REPEAT_PAGES {
                return Err(YamPdfError::new(
                    INVALID_INPUT,
                    "repeat",
                    format!("the count is too large: {count} (the maximum is {MAX_REPEAT_PAGES})"),
                ));
            }
            let parts = run_documents(&[source], recycle, opts)?;
            let single = optimize_rendered_pdf_with_policy(&parts.into_iter().next().unwrap(), &source_policy, "repeat")?;
            let pages = crate::pdf::pdf_service::inspect(&single, "repeat")?.pages as u64;
            let total = pages.saturating_mul(count);
            if total > MAX_REPEAT_PAGES {
                return Err(YamPdfError::new(
                    INVALID_INPUT,
                    "repeat",
                    format!(
                        "the repeat asks for too many pages: {pages} pages repeated {count} times is {total} pages (the maximum is {MAX_REPEAT_PAGES})"
                    ),
                ));
            }
            let repeated = crate::pdf::pdf_service::repeat(&single, count as usize, "repeat")?;
            Ok(repeated)
        }
    }
}

fn concat(parts: Vec<Vec<u8>>) -> Result<Vec<u8>, YamPdfError> {
    if parts.len() == 1 { return Ok(parts.into_iter().next().unwrap()); }
    merge(&parts, "renderBatch")
}

fn run_documents(docs: &[RenderJob], recycle_every: u64, opts: &PlannerOptions) -> Result<Vec<Vec<u8>>, YamPdfError> {
    let staging = staging_dir()?;
    let mut out: Vec<Vec<u8>> = Vec::new();
    let mut session: Option<RenderSession> = None;
    let mut used: u64 = 0;
    let result = (|| -> Result<(), YamPdfError> {
        for doc in docs {
            let html_path = stage_doc(doc, &staging)?;
            if session.is_none() || used >= recycle_every {
                if let Some(mut s) = session.take() { s.close(); }
                session = Some(RenderSession::start(opts.chrome.as_ref(), 30000)?);
                used = 0;
            }
            let ropts = render_options(doc)?;
            match session.as_mut().unwrap().render(&html_path, &ropts) {
                Ok(pdf) => { out.push(pdf); used += 1; }
                Err(e) => {
                    // drop the session on failure; next doc starts clean
                    if let Some(mut s) = session.take() { s.close(); }
                    return Err(e);
                }
            }
        }
        Ok(())
    })();
    if let Some(mut s) = session.take() { s.close(); }
    let _ = std::fs::remove_dir_all(&staging);
    result?;
    Ok(out)
}


/// Helper for host adapters: a host callback failure maps to CANCELLED.
pub fn cancelled(item: usize, msg: &str) -> YamPdfError {
    YamPdfError::new(CANCELLED, "repeat", format!("host callback failed at item {item}: {}", msg.chars().take(200).collect::<String>()))
}

/// IO helper used by the worker binary.
pub fn io_error(op: &str, msg: impl Into<String>) -> YamPdfError {
    YamPdfError::new(IO_ERROR, op, msg)
}