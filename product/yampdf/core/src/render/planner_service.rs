//! Planner — execute(): render / renderBatch / repeat-count / compose,
//! ONE recycled engine session per job (recycleEvery honored), concatenation
//! through the PDF backend (no browser per item), styles through the real
//! Sass compiler, cleanup guaranteed on success/error/timeout.

use std::{sync::atomic::{AtomicBool, Ordering}, time::{Duration, Instant}};

use serde_json::{json, Value};

use crate::contract::errors_constant::{YamPdfError, CANCELLED, INVALID_INPUT, IO_ERROR, PDF_INVALID};
use crate::contract::job_contract::{compose_offsets_pt, contract_sheet_to_pt, validate_job, EnginePolicy, FileRepeatRequest, Job, RenderJob, REPEAT_FILE_HINT, REPEAT_PAGE_LIMIT};
use crate::engine::engine_service::{ApprovedEngine, resolve_validated_engine};
use crate::engine::engine_manager_service::provisioning_deadline;
use crate::pdf::pdf_service::{inspect, interleave, merge, optimize_owned_rendered_pdf, page_indices_in_order, preflight_repeat_destination, repeat_to_path, LargeRepeatLimits, LargeRepeatResult};
use crate::render::render_service::{attach_unique_pdf_image_matches, reset_pdf_image_matches, owned_staging_dir, render_options, stage_render, RenderImageEvidence, RenderSession};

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

/// Execute a validated neutral job JSON → PDF bytes.
pub fn execute_json(job_json: &str, opts: &PlannerOptions) -> Result<Vec<u8>, YamPdfError> {
    let input: Value = serde_json::from_str(job_json)
        .map_err(|e| YamPdfError::new(crate::contract::errors_constant::INVALID_INPUT, "render", format!("bad job json: {e}")))?;
    execute(&input, opts)
}

/// Execute a validated neutral job → PDF bytes (full planner semantics).
pub fn execute(input: &Value, opts: &PlannerOptions) -> Result<Vec<u8>, YamPdfError> {
    execute_controlled(input, opts, &AtomicBool::new(false))
}

pub(crate) fn execute_controlled(input: &Value, opts: &PlannerOptions, cancel: &AtomicBool) -> Result<Vec<u8>, YamPdfError> {
    let job = validate_job(input)?;
    let recycle = input.get("recycleEvery").and_then(|v| v.as_u64())
        .or(opts.recycle_every)
        .unwrap_or(DEFAULT_RECYCLE);
    match job {
        Job::Render(doc) => {
            let policy = doc.image_optimization.clone();
            let parts = run_documents(&[doc], recycle, opts, cancel, "render")?;
            optimize_owned_rendered_pdf(parts.into_iter().next().unwrap(), &policy, "render")
        }
        Job::Batch(docs) => {
            let parts = run_documents(&docs, recycle, opts, cancel, "renderBatch")?;
            let parts = parts.into_iter().zip(&docs).map(|(bytes, doc)| {
                optimize_owned_rendered_pdf(bytes, &doc.image_optimization, "renderBatch")
            }).collect::<Result<Vec<_>, _>>()?;
            let rendered = if input.get("repeatOrder").and_then(|value| value.as_str()) == Some("interleaved") {
                interleave(&parts, "renderBatch")?
            } else {
                concat(parts)?
            };
            Ok(rendered)
        }
        Job::Compose(cj) => {
            let sheet_pt = contract_sheet_to_pt(cj.get("sheet").unwrap())?;
            let [margin_pt, gap_pt] = compose_offsets_pt(&cj)?;
            let inputs = cj.get("inputs").and_then(|v| v.as_array()).unwrap();
            let mut bufs = Vec::new();
            for (i, v) in inputs.iter().enumerate() {
                let p = v.as_str().unwrap_or("");
                bufs.push(std::fs::read(p).map_err(|_| YamPdfError::new(crate::contract::errors_constant::RESOURCE_MISSING, "compose", format!("pdf not found: {p} (input {i})")))?);
            }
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
            let parts = run_documents(&[source], recycle, opts, cancel, "repeat")?;
            let single = optimize_owned_rendered_pdf(parts.into_iter().next().unwrap(), &source_policy, "repeat")?;
            let pages = crate::pdf::pdf_service::inspect(&single, "repeat")?.pages as u64;
            let total = pages.saturating_mul(count);
            if total > REPEAT_PAGE_LIMIT as u64 {
                return Err(YamPdfError::new(
                    INVALID_INPUT,
                    "repeat",
                    format!(
                        "the repeat asks for too many pages: {pages} pages repeated {count} times is {total} pages (the maximum is {REPEAT_PAGE_LIMIT}); {REPEAT_FILE_HINT}"
                    ),
                ));
            }
            let repeated = crate::pdf::pdf_service::repeat(&single, count as usize, "repeat")?;
            Ok(repeated)
        }
    }
}

/// Execute a render job once and return bounded, URL-free image metadata beside
/// the same PDF bytes. Callers opt in; the normal planner path is unchanged.
pub fn execute_with_image_evidence(input: &Value, opts: &PlannerOptions) -> Result<(Vec<u8>, Value), YamPdfError> {
    execute_with_image_evidence_controlled(input, opts, &AtomicBool::new(false))
}

pub(crate) fn execute_with_image_evidence_controlled(input: &Value, opts: &PlannerOptions, cancel: &AtomicBool) -> Result<(Vec<u8>, Value), YamPdfError> {
    let job = validate_job(input)?;
    let (pdf, documents, repeated, batch_matched) = match job {
        Job::Render(doc) => {
            let mut rendered = run_documents_with_evidence(&[doc.clone()], input.get("recycleEvery").and_then(Value::as_u64).or(opts.recycle_every).unwrap_or(DEFAULT_RECYCLE), opts, cancel, "render")?;
            let item = rendered.remove(0);
            let pdf = optimize_owned_rendered_pdf(item.pdf, &doc.image_optimization, "render")?;
            (pdf, vec![EvidenceDocument { source_ordinal: 0, evidence: item.evidence }], false, false)
        }
        Job::Batch(docs) => {
            let recycle = input.get("recycleEvery").and_then(Value::as_u64).or(opts.recycle_every).unwrap_or(DEFAULT_RECYCLE);
            let rendered = run_documents_with_evidence(&docs, recycle, opts, cancel, "renderBatch")?;
            let mut parts = Vec::with_capacity(rendered.len());
            let mut evidence = Vec::with_capacity(rendered.len());
            for (source_ordinal, (item, doc)) in rendered.into_iter().zip(&docs).enumerate() {
                parts.push(optimize_owned_rendered_pdf(item.pdf, &doc.image_optimization, "renderBatch")?);
                evidence.push(EvidenceDocument { source_ordinal: source_ordinal as u32, evidence: item.evidence });
            }
            let interleaved = input.get("repeatOrder").and_then(Value::as_str) == Some("interleaved");
            match_batch_image_evidence(&parts, &mut evidence, interleaved)?;
            let pdf = if interleaved {
                interleave(&parts, "renderBatch")?
            } else { concat(parts)? };
            (pdf, evidence, false, true)
        }
        Job::RepeatCount { source, count } => {
            let recycle = input.get("recycleEvery").and_then(Value::as_u64).or(opts.recycle_every).unwrap_or(DEFAULT_RECYCLE);
            let mut rendered = run_documents_with_evidence(&[source.clone()], recycle, opts, cancel, "repeat")?;
            let item = rendered.remove(0);
            let single = optimize_owned_rendered_pdf(item.pdf, &source.image_optimization, "repeat")?;
            let pages = crate::pdf::pdf_service::inspect(&single, "repeat")?.pages as u64;
            let total = pages.saturating_mul(count);
            if total > REPEAT_PAGE_LIMIT as u64 {
                return Err(YamPdfError::new(INVALID_INPUT, "repeat", format!("the repeat asks for too many pages: {pages} pages repeated {count} times is {total} pages (the maximum is {REPEAT_PAGE_LIMIT}); {REPEAT_FILE_HINT}")));
            }
            let pdf = crate::pdf::pdf_service::repeat(&single, count as usize, "repeat")?;
            (pdf, vec![EvidenceDocument { source_ordinal: 0, evidence: item.evidence }], count != 1, false)
        }
        Job::Compose(_) => return Err(YamPdfError::new(INVALID_INPUT, "compose", "image evidence is only available for render operations")),
    };

    let mut documents = documents;
    if !batch_matched {
        for document in &mut documents {
            if let Some(evidence) = &mut document.evidence {
                reset_pdf_image_matches(evidence);
                if !repeated {
                    attach_unique_pdf_image_matches(&pdf, evidence);
                }
            }
        }
    }
    let documents: Vec<Value> = documents.into_iter().map(|document| {
        json!({"sourceOrdinal": document.source_ordinal, "evidence": document.evidence})
    }).collect();
    Ok((pdf, json!({"schemaVersion": 1, "documents": documents})))
}

struct EvidenceDocument {
    source_ordinal: u32,
    evidence: Option<RenderImageEvidence>,
}

struct RenderedDocument {
    pdf: Vec<u8>,
    evidence: Option<RenderImageEvidence>,
}

/// Correlate each batch source against only its own optimized PDF before the
/// documents are merged. Then translate source-local page indexes into the
/// final sequential or interleaved page order.
fn match_batch_image_evidence(
    parts: &[Vec<u8>],
    documents: &mut [EvidenceDocument],
    interleaved: bool,
) -> Result<(), YamPdfError> {
    if parts.len() != documents.len() {
        return Err(YamPdfError::new(IO_ERROR, "renderBatch", "image evidence source count does not match rendered documents"));
    }
    let page_counts = parts.iter()
        .map(|part| crate::pdf::pdf_service::inspect(part, "renderBatch").map(|info| info.pages))
        .collect::<Result<Vec<_>, _>>()?;
    let page_map = batch_page_index_map(&page_counts, interleaved);
    for (source_index, (part, document)) in parts.iter().zip(documents).enumerate() {
        let Some(evidence) = &mut document.evidence else { continue };
        reset_pdf_image_matches(evidence);
        attach_unique_pdf_image_matches(part, evidence);
        for placement in &mut evidence.placements {
            placement.page_index = placement.page_index.and_then(|local| {
                page_map.get(source_index)?.get(local as usize).copied().and_then(|global| u32::try_from(global).ok())
            });
        }
    }
    Ok(())
}

/// Map each source-local page index to its final index using the same round
/// robin ordering as `pdf_service::interleave`.
fn batch_page_index_map(page_counts: &[usize], interleaved: bool) -> Vec<Vec<usize>> {
    let mut result: Vec<Vec<usize>> = page_counts.iter().map(|count| vec![0; *count]).collect();
    for (index, (source, page)) in page_indices_in_order(page_counts.iter().copied(), interleaved).enumerate() {
        result[source][page] = index;
    }
    result
}

fn run_documents_with_evidence(docs: &[RenderJob], recycle_every: u64, opts: &PlannerOptions, cancel: &AtomicBool, operation: &str) -> Result<Vec<RenderedDocument>, YamPdfError> {
    run_documents_controlled(docs, recycle_every, opts, cancel, operation, None, true)
}

fn concat(parts: Vec<Vec<u8>>) -> Result<Vec<u8>, YamPdfError> {
    if parts.len() == 1 { return Ok(parts.into_iter().next().unwrap()); }
    merge(&parts, "renderBatch")
}

fn run_documents(docs: &[RenderJob], recycle_every: u64, opts: &PlannerOptions, cancel: &AtomicBool, operation: &str) -> Result<Vec<Vec<u8>>, YamPdfError> {
    Ok(run_documents_controlled(docs, recycle_every, opts, cancel, operation, None, false)?
        .into_iter().map(|document| document.pdf).collect())
}

fn run_documents_controlled(
    docs: &[RenderJob], recycle_every: u64, opts: &PlannerOptions, cancel: &AtomicBool,
    operation: &str, hard_deadline: Option<Instant>, include_evidence: bool,
) -> Result<Vec<RenderedDocument>, YamPdfError> {
    // Reject invalid geometry anywhere in a batch before provisioning Chromium.
    let options = docs.iter().map(render_options).collect::<Result<Vec<_>, _>>()?;
    let policy = docs.iter().map(|doc| doc.engine_policy).fold(EnginePolicy::Managed, EnginePolicy::shared);
    let deadline = hard_deadline.map_or_else(provisioning_deadline, |limit| limit.min(provisioning_deadline()));
    let staging_guard = owned_staging_dir()?;
    let staging = staging_guard.path();
    let mut out = Vec::new();
    let mut engine = opts.chrome.clone();
    let mut session: Option<RenderSession> = None;
    let mut used = 0;
    let result = (|| -> Result<(), YamPdfError> {
        for (doc, render_options) in docs.iter().zip(&options) {
            if cancel.load(Ordering::Relaxed) {
                return Err(YamPdfError::new(CANCELLED, operation, "render cancelled"));
            }
            if let Some(limit) = hard_deadline { file_repeat_remaining(limit, cancel)?; }
            let staged = stage_render(doc, staging)?;
            if engine.is_none() {
                engine = Some(resolve_validated_engine(policy, deadline, cancel)
                    .map_err(|error| YamPdfError::new(error.code, operation, error.message))?);
            }
            if session.is_none() || used >= recycle_every {
                if let Some(mut old) = session.take() { old.close(); }
                let timeout_ms = match hard_deadline {
                    Some(limit) => file_repeat_remaining(limit, cancel)?.as_millis().clamp(1, 30_000) as u64,
                    None => 30_000,
                };
                session = Some(RenderSession::start_controlled(engine.as_ref(), timeout_ms, cancel)?);
                used = 0;
            }
            let rendered = session.as_mut().unwrap().render_staged(staged, render_options, include_evidence);
            if cancel.load(Ordering::Relaxed) {
                return Err(YamPdfError::new(CANCELLED, operation, "render cancelled"));
            }
            let rendered = rendered?;
            if let Some(size) = render_options.size_mm {
                verify_rendered_size(&rendered.pdf, size, operation)?;
            }
            out.push(RenderedDocument { pdf: rendered.pdf, evidence: rendered.image_evidence });
            used += 1;
        }
        Ok(())
    })();
    if let Some(mut session) = session.take() { session.close(); }
    result?;
    Ok(out)
}

fn verify_rendered_size(pdf: &[u8], [width, height]: [f64; 2], operation: &str) -> Result<(), YamPdfError> {
    // Chromium quantizes CSS lengths before serializing PDF points.
    const PRINT_ROUNDING_MM: f64 = 0.5;
    let inspected = inspect(pdf, operation)?;
    if inspected.pages == 0 {
        return Err(YamPdfError::new(PDF_INVALID, operation, "rendered PDF has no pages"));
    }
    for (index, (actual_width, actual_height)) in inspected.boxes_mm.into_iter().enumerate() {
        let matches = actual_width > 0.0 && actual_height > 0.0
            && (actual_width - width).abs() <= PRINT_ROUNDING_MM
            && (actual_height - height).abs() <= PRINT_ROUNDING_MM;
        if !matches {
            return Err(YamPdfError::new(
                INVALID_INPUT,
                operation,
                format!(
                    "rendered page {} measures {actual_width:.3} × {actual_height:.3} mm; expected {width:.3} × {height:.3} mm. Check @page rules or use size: 'css' to keep template geometry",
                    index + 1,
                ),
            ));
        }
    }
    Ok(())
}

pub(crate) fn file_repeat_remaining(deadline: Instant, cancel: &AtomicBool) -> Result<Duration, YamPdfError> {
    if cancel.load(Ordering::Relaxed) {
        return Err(YamPdfError::new(CANCELLED, "repeat", "file repeat cancelled"));
    }
    let remaining = deadline.saturating_duration_since(Instant::now());
    if remaining.is_zero() {
        return Err(YamPdfError::new(CANCELLED, "repeat", "file repeat deadline elapsed"));
    }
    Ok(remaining)
}

pub(crate) fn execute_file_repeat(
    request: FileRepeatRequest, deadline: Instant, cancel: &AtomicBool, opts: &PlannerOptions,
) -> Result<LargeRepeatResult, YamPdfError> {
    file_repeat_remaining(deadline, cancel)?;
    preflight_repeat_destination(&request.output, request.overwrite)?;
    let policy = request.source.image_optimization.clone();
    let rendered = run_documents_controlled(&[request.source], DEFAULT_RECYCLE, opts, cancel, "repeat", Some(deadline), false);
    file_repeat_remaining(deadline, cancel)?;
    let source = optimize_owned_rendered_pdf(rendered?.remove(0).pdf, &policy, "repeat")?;
    let limits = LargeRepeatLimits {
        max_duration: file_repeat_remaining(deadline, cancel)?,
        ..LargeRepeatLimits::default()
    };
    repeat_to_path(&source, request.count, &request.output, request.overwrite, limits, cancel)
}

/// Helper for host adapters: a host callback failure maps to CANCELLED.
pub fn cancelled(item: usize, msg: &str) -> YamPdfError {
    YamPdfError::new(CANCELLED, "repeat", format!("host callback failed at item {item}: {}", msg.chars().take(200).collect::<String>()))
}

/// IO helper used by the worker binary.
pub fn io_error(op: &str, msg: impl Into<String>) -> YamPdfError {
    YamPdfError::new(IO_ERROR, op, msg)
}

#[cfg(test)]
mod image_evidence_batch_tests {
    use super::*;
    use lopdf::{content::{Content, Operation}, dictionary, Dictionary, Document, Object, Stream};
    use sha2::{Digest, Sha256};

    fn tiny_image_pdf(page_count: usize, image_page: Option<usize>) -> Vec<u8> {
        let mut document = Document::with_version("1.7");
        let pages_id = document.new_object_id();
        let catalog_id = document.new_object_id();
        let mut page_ids = Vec::new();
        for page_index in 0..page_count {
            let page_id = document.new_object_id();
            page_ids.push(page_id);
            let mut resources = Dictionary::new();
            let operations = if image_page == Some(page_index) {
                let image_id = document.add_object(Object::Stream(Stream::new(dictionary! {
                    "Type" => "XObject", "Subtype" => "Image", "Width" => 1, "Height" => 1,
                    "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8,
                }, vec![11, 22, 33])));
                resources.set("XObject", Object::Dictionary(Dictionary::from_iter([("Im1", Object::Reference(image_id))])));
                vec![Operation::new("Do", vec![Object::Name(b"Im1".to_vec())])]
            } else {
                Vec::new()
            };
            let content_id = document.add_object(Object::Stream(Stream::new(
                Dictionary::new(), Content { operations }.encode().unwrap(),
            )));
            document.objects.insert(page_id, Object::Dictionary(dictionary! {
                "Type" => "Page", "Parent" => Object::Reference(pages_id),
                "MediaBox" => vec![0.into(), 0.into(), 100.into(), 100.into()],
                "Resources" => Object::Dictionary(resources), "Contents" => Object::Reference(content_id),
            }));
        }
        document.objects.insert(pages_id, Object::Dictionary(dictionary! {
            "Type" => "Pages", "Kids" => page_ids.iter().copied().map(Object::Reference).collect::<Vec<_>>(),
            "Count" => page_count as i64,
        }));
        document.objects.insert(catalog_id, Object::Dictionary(dictionary! {
            "Type" => "Catalog", "Pages" => Object::Reference(pages_id),
        }));
        document.trailer.set("Root", Object::Reference(catalog_id));
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    fn evidence(source_ordinal: u32) -> EvidenceDocument {
        let pixels = [11, 22, 33];
        let pixel_sha256 = Sha256::digest(pixels).iter().map(|byte| format!("{byte:02x}")).collect();
        EvidenceDocument {
            source_ordinal,
            evidence: Some(RenderImageEvidence {
                schema_version: 1,
                complete: true,
                truncated: false,
                omitted_placement_count: 0,
                placements: vec![crate::render::render_service::ImagePlacementEvidence {
                    placement_id: "img-000001".into(),
                    page_index: None,
                    source: crate::render::render_service::ImageSourceEvidence {
                        kind: "inline-data".into(), mime: Some("image/png".into()),
                        sha256: Some("a".repeat(64)), pixel_sha256: Some(pixel_sha256), byte_length: Some(70),
                    },
                    natural: crate::render::render_service::ImageDimensions { width_px: Some(1), height_px: Some(1) },
                    printed: crate::render::render_service::PrintedImageDimensions {
                        css_width_px: Some(1.0), css_height_px: Some(1.0), width_pt: Some(0.75), height_pt: Some(0.75),
                    },
                    embedded: crate::render::render_service::EmbeddedImageEvidence {
                        status: "unmatched".into(), width_px: None, height_px: None, color_components: None,
                        retained_pixel_ratio: None, psnr_db: None,
                    },
                }],
            }),
        }
    }

    #[test]
    fn batch_match_is_source_partitioned_and_page_indices_follow_both_orders() {
        // Source 0 observed the same image, but its own printed PDF omitted it
        // (for example, print clipping). Source 1 is the only PDF containing
        // that image. It must not be attributed to source 0.
        let parts = [tiny_image_pdf(2, None), tiny_image_pdf(1, Some(0))];
        let interleaved_pdf = interleave(&parts, "renderBatch").unwrap();
        let mut interleaved = [evidence(0), evidence(1)];
        match_batch_image_evidence(&parts, &mut interleaved, true).unwrap();
        let first = &interleaved[0].evidence.as_ref().unwrap().placements[0];
        let second = &interleaved[1].evidence.as_ref().unwrap().placements[0];
        assert_eq!(first.embedded.status, "unmatched");
        assert_eq!(first.page_index, None);
        assert_eq!(second.embedded.status, "exact-pixels");
        assert_eq!(second.page_index, Some(1));
        assert_eq!(crate::pdf::pdf_service::inspect(&interleaved_pdf, "renderBatch").unwrap().pages, 3);

        let sequential_pdf = merge(&parts, "renderBatch").unwrap();
        let mut sequential = [evidence(0), evidence(1)];
        match_batch_image_evidence(&parts, &mut sequential, false).unwrap();
        let first = &sequential[0].evidence.as_ref().unwrap().placements[0];
        let second = &sequential[1].evidence.as_ref().unwrap().placements[0];
        assert_eq!(first.embedded.status, "unmatched");
        assert_eq!(second.embedded.status, "exact-pixels");
        assert_eq!(second.page_index, Some(2));
        assert_eq!(crate::pdf::pdf_service::inspect(&sequential_pdf, "renderBatch").unwrap().pages, 3);
    }

    #[test]
    fn batch_page_index_map_matches_merge_order_for_uneven_inputs() {
        assert_eq!(batch_page_index_map(&[2, 1, 3], false), vec![vec![0, 1], vec![2], vec![3, 4, 5]]);
        assert_eq!(batch_page_index_map(&[2, 1, 3], true), vec![vec![0, 3], vec![1], vec![2, 4, 5]]);
    }
}
