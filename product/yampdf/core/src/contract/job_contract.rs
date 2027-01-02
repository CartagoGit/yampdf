//! YamPdf neutral contract v0 — the executable validator.
//! The JSON schema (core/contract/job.schema.json) is the source of truth for
//! shape; this module enforces it with stable INVALID_INPUT diagnostics
//! before any engine launch.

use serde_json::Value;
use std::{path::PathBuf, sync::OnceLock, time::Duration};

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct InlinePdfLimits {
    pub decoded_pdf_bytes: usize,
    pub aggregate_decoded_bytes: usize,
    pub request_bytes: usize,
    pub pages: usize,
    pub object_ids: usize,
    pub estimated_graph_bytes: usize,
}

fn embedded_job_schema() -> &'static Value {
    static SCHEMA: OnceLock<Value> = OnceLock::new();
    SCHEMA.get_or_init(|| {
        serde_json::from_str(include_str!("../../contract/job.schema.json"))
            .expect("embedded job schema is valid JSON")
    })
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RenderSourceLimits {
    pub html_bytes: usize,
    pub stylesheet_bytes: usize,
    pub aggregate_stylesheet_bytes: usize,
    pub stylesheets: usize,
}

pub(crate) fn render_source_limits() -> &'static RenderSourceLimits {
    static LIMITS: OnceLock<RenderSourceLimits> = OnceLock::new();
    LIMITS.get_or_init(|| {
        serde_json::from_value(embedded_job_schema()["x-yampdf-render-source-limits"].clone())
            .expect("embedded job schema specifies render source limits")
    })
}

pub(crate) fn enforce_render_source_bytes(
    bytes: usize,
    limit: usize,
    operation: &str,
    source: &str,
) -> Result<(), YamPdfError> {
    if bytes > limit {
        return Err(fail(operation, format!("{source} exceeds its {limit}-byte limit")));
    }
    Ok(())
}

pub(crate) fn enforce_render_stylesheet_count(length: usize, operation: &str) -> Result<(), YamPdfError> {
    let limit = render_source_limits().stylesheets;
    if length > limit {
        return Err(fail(operation, format!("styles exceeds its {limit}-entry limit")));
    }
    Ok(())
}

pub(crate) fn inline_pdf_limits() -> (&'static InlinePdfLimits, usize) {
    static LIMITS: OnceLock<(InlinePdfLimits, usize)> = OnceLock::new();
    let (limits, max_inputs) = LIMITS.get_or_init(|| {
        let schema = embedded_job_schema();
        let limits = serde_json::from_value(schema["x-yampdf-inline-pdf-limits"].clone())
            .expect("embedded job schema specifies inline PDF limits");
        let max_inputs = schema["properties"]["inputsBase64"]["maxItems"]
            .as_u64()
            .and_then(|value| usize::try_from(value).ok())
            .expect("embedded job schema specifies the maximum number of inline PDFs");
        (limits, max_inputs)
    });
    (limits, *max_inputs)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PageArrangementLimits {
    pub inputs: usize,
    pub selections: usize,
}

pub(crate) fn page_arrangement_limits() -> &'static PageArrangementLimits {
    static LIMITS: OnceLock<PageArrangementLimits> = OnceLock::new();
    LIMITS.get_or_init(|| {
        serde_json::from_value(embedded_job_schema()["x-yampdf-page-arrangement-limits"].clone())
            .expect("embedded job schema specifies page arrangement limits")
    })
}

#[cfg(feature = "pdf-signatures")]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SignatureVerificationLimits {
    pub file_pdf_bytes: usize,
    pub trust_anchors: usize,
    pub trust_anchor_pem_bytes: usize,
    pub aggregate_trust_anchor_pem_bytes: usize,
    pub path_bytes: usize,
}

#[cfg(feature = "pdf-signatures")]
pub(crate) fn signature_verification_limits() -> &'static SignatureVerificationLimits {
    static LIMITS: OnceLock<SignatureVerificationLimits> = OnceLock::new();
    LIMITS.get_or_init(|| {
        serde_json::from_value(embedded_job_schema()["x-yampdf-signature-verification-limits"].clone())
            .expect("embedded job schema specifies signature verification limits")
    })
}

#[cfg(feature = "pdf-signatures")]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SignatureSigningLimits {
    pub pdf_bytes: usize,
    pub path_bytes: usize,
    pub config_bytes: usize,
    pub pkcs12_bytes: usize,
    pub passphrase_bytes: usize,
    pub signer_alias_bytes: usize,
    pub max_signer_aliases: usize,
    pub trust_anchors: usize,
    pub trust_anchor_pem_bytes: usize,
    pub aggregate_trust_anchor_pem_bytes: usize,
    pub minimum_reserved_cms_bytes: usize,
    pub maximum_reserved_cms_bytes: usize,
}

#[cfg(feature = "pdf-signatures")]
pub(crate) fn signature_signing_limits() -> &'static SignatureSigningLimits {
    static LIMITS: OnceLock<SignatureSigningLimits> = OnceLock::new();
    LIMITS.get_or_init(|| {
        serde_json::from_value(embedded_job_schema()["x-yampdf-signing-limits"].clone())
            .expect("embedded job schema specifies signature signing limits")
    })
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ImageEvidenceLimits {
    pub max_dimension: u32,
    pub max_placements: usize,
    pub inline_source_bytes: usize,
    pub browser_decoded_pixel_bytes: usize,
    pub pdf_decoded_pixel_bytes: usize,
    pub metadata_bytes: usize,
    pub max_mime_bytes: usize,
}

/// Parse evidence bounds from the embedded neutral schema once, and only on
/// the opt-in evidence path.
pub(crate) fn image_evidence_limits() -> &'static ImageEvidenceLimits {
    static LIMITS: OnceLock<ImageEvidenceLimits> = OnceLock::new();
    LIMITS.get_or_init(|| {
        serde_json::from_value(embedded_job_schema()["x-yampdf-image-evidence-limits"].clone())
            .expect("embedded job schema specifies image evidence limits")
    })
}

use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT};

pub const CONTRACT_VERSION: u64 = 0;

include!(concat!(env!("OUT_DIR"), "/repeat_limit.rs"));

#[derive(Debug, Clone)]
pub struct StyleSpec {
    pub kind: String, // css | scss | sass
    pub content: Option<String>,
    pub file: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImageOptimization {
    None,
    Lossless,
    Lossy { quality_percent: u8 },
}

impl Default for ImageOptimization {
    fn default() -> Self {
        Self::Lossless
    }
}

/// A validated engine policy. An omitted policy is resolved by the native
/// engine service using the same installed/source cache classification.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EnginePolicy {
    Omitted,
    Pinned,
    Offline,
    Managed,
}

impl EnginePolicy {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Omitted => "omitted",
            Self::Pinned => "pinned",
            Self::Offline => "offline",
            Self::Managed => "managed",
        }
    }

    /// A shared browser may provision only when every document permits it.
    pub(crate) fn shared(self, other: Self) -> Self {
        match (self, other) {
            (Self::Offline, _) | (_, Self::Offline) => Self::Offline,
            (Self::Pinned, _) | (_, Self::Pinned) => Self::Pinned,
            (Self::Omitted, _) | (_, Self::Omitted) => Self::Omitted,
            _ => Self::Managed,
        }
    }

    fn inherit(self, root: Self) -> Self {
        match (root, self) {
            (Self::Offline, _) => Self::Offline,
            (Self::Pinned, Self::Offline) => Self::Offline,
            (Self::Pinned, _) => Self::Pinned,
            (_, Self::Omitted) => root,
            _ => self,
        }
    }
}

#[derive(Debug, Clone)]
pub struct RenderJob {
    pub html: Option<String>,
    pub html_file: Option<String>,
    pub base_dir: Option<String>,
    pub styles: Vec<StyleSpec>,
    /// ["100mm","50mm"] | named format | "css"
    pub size: Option<Value>,
    /// Page margin, as declared ("20mm"). None = no margin (the default).
    pub margin: Option<String>,
    pub js: bool,
    /// Whether the document may reach the NETWORK. False by default: the
    /// threat model (docs/planning/05-runtime-security.md) says "document JS
    /// and network disabled unless authorized", and a document that names an
    /// external URL must not make the machine contact it.
    pub network: bool,
    pub wait_for_network: bool,
    pub image_optimization: ImageOptimization,
    pub engine_policy: EnginePolicy,
    pub recycle_every: Option<u64>,
}

#[derive(Debug, Clone)]
pub enum Job {
    Render(RenderJob),
    Batch(Vec<RenderJob>),
    /// Identical-source repeat: render once, duplicate via the PDF backend.
    RepeatCount { source: RenderJob, count: u64 },
    /// Imposition onto physical sheets (pure PDF op, no engine).
    Compose(Value),
}

fn fail(operation: &str, msg: impl Into<String>) -> YamPdfError {
    YamPdfError::new(INVALID_INPUT, operation, msg)
}

fn is_length(v: &Value) -> bool {
    v.as_str().is_some_and(|value| contract_length_to_mm(value).is_ok())
}

fn valid_size(v: &Value) -> bool {
    v.as_str() == Some("css") || render_size_mm(v, true).is_some()
}

/// Parse a nonnegative, finite length string to millimeters.
pub fn length_to_mm(value: &str) -> Result<f64, YamPdfError> {
    parse_length_mm(value, false)
}

fn contract_length_to_mm(value: &str) -> Result<f64, YamPdfError> {
    parse_length_mm(value, true)
}

fn parse_length_mm(value: &str, wire_syntax: bool) -> Result<f64, YamPdfError> {
    let bad_length = || fail("units", format!("bad length: {value}"));
    let value = value.trim();
    let end = value.bytes().take_while(|b| b.is_ascii_digit() || *b == b'.').count();
    let (number, unit) = value.split_at(end);
    // The direct helper historically accepts decimal points next to the unit or
    // at the start; wire lengths require a digit on either side of the point.
    if wire_syntax && (number.starts_with('.') || number.ends_with('.')) {
        return Err(bad_length());
    }
    let number: f64 = number.parse().map_err(|_| bad_length())?;
    let factor = match unit {
        "mm" => 1.0,
        "cm" => 10.0,
        "in" => 25.4,
        "pt" => 25.4 / 72.0,
        _ => return Err(fail("units", format!("bad unit: {value}"))),
    };
    let mm = number * factor;
    if !mm.is_finite() {
        return Err(bad_length());
    }
    Ok(mm)
}

fn physical_size_mm(size: &Value, wire_syntax: bool) -> Option<[f64; 2]> {
    if let Some(dimensions) = size.as_array() {
        let [width, height] = dimensions.as_slice() else { return None };
        let width = parse_length_mm(width.as_str()?, wire_syntax).ok()?;
        let height = parse_length_mm(height.as_str()?, wire_syntax).ok()?;
        return (width > 0.0 && height > 0.0).then_some([width, height]);
    }
    format_to_mm(size)
}

pub(crate) fn page_css_length(mm: f64) -> String {
    format!("{mm:.6}mm")
}

fn render_size_mm(size: &Value, wire_syntax: bool) -> Option<[f64; 2]> {
    // Reject a dimension that would become zero in the generated @page rule.
    physical_size_mm(size, wire_syntax)
        .filter(|size| size.iter().all(|mm| page_css_length(*mm) != "0.000000mm"))
}

const PT_PER_MM: f64 = 72.0 / 25.4;

/// Resolve a contract sheet spec (named format or ["210mm","297mm"]) to pt.
pub fn sheet_to_pt(sheet: &Value) -> Result<[f64; 2], YamPdfError> {
    sheet_size_pt(sheet, false)
}

pub(crate) fn contract_sheet_to_pt(sheet: &Value) -> Result<[f64; 2], YamPdfError> {
    sheet_size_pt(sheet, true)
}

fn sheet_size_pt(sheet: &Value, wire_syntax: bool) -> Result<[f64; 2], YamPdfError> {
    physical_size_mm(sheet, wire_syntax)
        .map(|size| size.map(|mm| mm * PT_PER_MM))
        .filter(|size| size.iter().all(|pt| pt.is_finite()))
        .ok_or_else(|| fail("compose", "compose sheet needs two positive finite dimensions (named format or [w,h])"))
}

pub(crate) fn compose_offsets_pt(job: &Value) -> Result<[f64; 2], YamPdfError> {
    let read = |field: &str| {
        let Some(value) = job.get(field) else { return Ok(0.0) };
        value.as_str().and_then(|value| contract_length_to_mm(value).ok())
            .map(|mm| mm * PT_PER_MM)
            .filter(|pt| pt.is_finite())
            .ok_or_else(|| fail("compose", format!("{field} must be a nonnegative length with units and finite in points")))
    };
    Ok([read("margin")?, read("gap")?])
}

/// Named format → [widthMm, heightMm]; "css" → None (honor @page).
pub fn format_to_mm(size: &Value) -> Option<[f64; 2]> {
    match size.as_str()? {
        "A4" => Some([210.0, 297.0]),
        "A3" => Some([297.0, 420.0]),
        "A5" => Some([148.0, 210.0]),
        "Letter" => Some([215.9, 279.4]),
        "Legal" => Some([215.9, 355.6]),
        _ => None,
    }
}

/// Effective page size in mm for a validated render job (None = honor CSS).
pub fn size_mm(job: &RenderJob) -> Result<Option<[f64; 2]>, YamPdfError> {
    let Some(size) = &job.size else { return Ok(None) };
    if size.as_str() == Some("css") { return Ok(None); }
    render_size_mm(size, false).map(Some)
        .ok_or_else(|| fail("size", "size must be [width,height] with positive finite dimensions or a named format"))
}

/// Effective page margin in mm for a validated render job (None = no margin).
///
/// The margin is converted with the SAME rules as the size, so "20mm" and
/// the other length forms a caller may write all mean the same thing.
pub fn margin_mm(job: &RenderJob) -> Result<Option<f64>, YamPdfError> {
    let Some(margin) = &job.margin else { return Ok(None) };
    Ok(Some(length_to_mm(margin)?))
}

/// A field of the WRONG type is REFUSED, never quietly ignored.
///
/// A job that asks for the network to be waited for with a string would
/// otherwise be rendered as if it had not asked, and a base directory that
/// is a number would be dropped: the document's relative resources would
/// resolve against the wrong directory. The refusal names the field, so the
/// caller knows what to fix.
fn typed_field(
    job: &Value,
    field: &str,
    operation: &str,
    ok: impl Fn(&Value) -> bool,
) -> Result<(), YamPdfError> {
    match job.get(field) {
        // An absent field keeps the default it had, and a null field is
        // the same absence: neither is a wrong type.
        None | Some(Value::Null) => Ok(()),
        Some(value) => {
            if ok(value) {
                Ok(())
            } else {
                Err(fail(operation, format!("{field} has the wrong type")))
            }
        }
    }
}

fn parse_image_optimization(j: &Value, operation: &str) -> Result<ImageOptimization, YamPdfError> {
    let Some(value) = j.get("imageOptimization") else {
        return Ok(ImageOptimization::default());
    };
    let policy = value.as_object()
        .ok_or_else(|| fail(operation, "imageOptimization must be an object"))?;
    let mode = policy.get("mode").and_then(Value::as_str)
        .ok_or_else(|| fail(operation, "imageOptimization.mode must be none/lossless/lossy"))?;
    let quality = policy.get("qualityPercent");
    match mode {
        "none" | "lossless" => {
            if quality.is_some() {
                return Err(fail(operation, "qualityPercent has no effect for none/lossless image optimization"));
            }
            Ok(if mode == "none" { ImageOptimization::None } else { ImageOptimization::Lossless })
        }
        "lossy" => {
            let quality_percent = quality.and_then(Value::as_u64)
                .filter(|value| (1..=100).contains(value))
                .ok_or_else(|| fail(operation, "lossy imageOptimization requires integer qualityPercent from 1 through 100"))?;
            Ok(ImageOptimization::Lossy { quality_percent: quality_percent as u8 })
        }
        _ => Err(fail(operation, "imageOptimization.mode must be none/lossless/lossy")),
    }
}

fn parse_engine_policy(job: &Value, operation: &str) -> Result<EnginePolicy, YamPdfError> {
    let Some(value) = job.get("enginePolicy") else { return Ok(EnginePolicy::Omitted) };
    match value.as_str() {
        Some("pinned") => Ok(EnginePolicy::Pinned),
        Some("offline") => Ok(EnginePolicy::Offline),
        Some("managed") => Ok(EnginePolicy::Managed),
        _ => Err(fail(operation, "enginePolicy must be pinned/offline/managed")),
    }
}

fn parse_recycle_every(job: &Value, operation: &str) -> Result<Option<u64>, YamPdfError> {
    let Some(value) = job.get("recycleEvery") else { return Ok(None) };
    value.as_u64().filter(|count| *count > 0).map(Some)
        .ok_or_else(|| fail(operation, "recycleEvery must be a positive integer"))
}

fn parse_render(j: &Value, operation: &str) -> Result<RenderJob, YamPdfError> {
    // The types of the fields that carry a meaning are checked BEFORE the
    // job is read, so a field of the wrong type is refused and named.
    typed_field(j, "html", operation, |v| v.is_string())?;
    typed_field(j, "htmlFile", operation, |v| v.is_string())?;
    typed_field(j, "baseDir", operation, |v| v.is_string())?;
    typed_field(j, "waitForNetwork", operation, |v| v.is_boolean())?;
    typed_field(j, "js", operation, |v| v.is_boolean())?;
    typed_field(j, "network", operation, |v| v.is_boolean())?;
    typed_field(j, "styles", operation, |v| v.is_array())?;
    typed_field(j, "size", operation, |v| v.is_array() || v.is_string())?;
    typed_field(j, "margin", operation, |v| v.is_string())?;
    let has_html = j.get("html").map(|v| v.is_string()).unwrap_or(false);
    let has_file = j.get("htmlFile").map(|v| v.is_string()).unwrap_or(false);
    if has_html == has_file {
        return Err(fail(operation, "exactly one of html / htmlFile is required"));
    }
    let limits = render_source_limits();
    let html = j.get("html").and_then(Value::as_str);
    if let Some(html) = html {
        enforce_render_source_bytes(html.len(), limits.html_bytes, operation, "html")?;
    }
    let mut styles = Vec::new();
    if let Some(st) = j.get("styles") {
        let arr = st.as_array().ok_or_else(|| fail(operation, "styles must be an array"))?;
        enforce_render_stylesheet_count(arr.len(), operation)?;
        let mut inline_bytes = 0usize;
        for s in arr {
            let kind = s.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if !matches!(kind, "css" | "scss" | "sass") {
                return Err(fail(operation, "style type must be css/scss/sass"));
            }
            typed_field(s, "content", operation, Value::is_string)?;
            typed_field(s, "file", operation, Value::is_string)?;
            let content = s.get("content").and_then(Value::as_str);
            let file = s.get("file").and_then(Value::as_str);
            if content.is_some() == file.is_some() {
                return Err(fail(operation, "each style needs exactly one of content / file"));
            }
            if let Some(content) = content {
                enforce_render_source_bytes(content.len(), limits.stylesheet_bytes, operation, "stylesheet")?;
                enforce_render_source_bytes(
                    content.len(), limits.aggregate_stylesheet_bytes - inline_bytes, operation, "inline stylesheets",
                )?;
                inline_bytes += content.len();
            }
            styles.push(StyleSpec {
                kind: kind.to_string(),
                content: content.map(String::from),
                file: file.map(String::from),
            });
        }
    }
    if let Some(size) = j.get("size") {
        if !valid_size(size) {
            return Err(fail(operation, "size must be [width,height] with positive finite dimensions or a named format"));
        }
    }
    if let Some(m) = j.get("margin") {
        if !is_length(m) { return Err(fail(operation, "margin must be a length with units")); }
    }
    if let Some(js) = j.get("js") {
        if !js.is_boolean() { return Err(fail(operation, "js must be boolean")); }
    }
    if let Some(n) = j.get("network") {
        if !n.is_boolean() { return Err(fail(operation, "network must be boolean")); }
    }
    let image_optimization = parse_image_optimization(j, operation)?;
    Ok(RenderJob {
        html: html.map(String::from),
        html_file: j.get("htmlFile").and_then(|v| v.as_str()).map(String::from),
        base_dir: j.get("baseDir").and_then(|v| v.as_str()).map(String::from),
        styles,
        size: j.get("size").filter(|v| !v.is_null()).cloned(),
        margin: j.get("margin").and_then(|v| v.as_str()).map(String::from),
        js: j.get("js").and_then(|v| v.as_bool()).unwrap_or(false),
        network: j.get("network").and_then(|v| v.as_bool()).unwrap_or(false),
        wait_for_network: j.get("waitForNetwork").and_then(|v| v.as_bool()).unwrap_or(false),
        image_optimization,
        engine_policy: parse_engine_policy(j, operation)?,
        recycle_every: parse_recycle_every(j, operation)?,
    })
}

/// Validate a neutral job JSON against contract v0 — same rules as the TS
/// oracle's validateJob. compose/repeat-data stay host-side in this slice
/// (the C ABI render path covers render/renderBatch/repeat-count).
pub fn validate_job(input: &Value) -> Result<Job, YamPdfError> {
    let operation = "validate";
    if !input.is_object() { return Err(fail(operation, "job must be an object")); }
    if input.get("contractVersion").and_then(|v| v.as_u64()) != Some(CONTRACT_VERSION) {
        return Err(fail(operation, format!("contractVersion must be {CONTRACT_VERSION} (contract v0)")));
    }
    match input.get("operation").and_then(|v| v.as_str()) {
        Some("render") => Ok(Job::Render(parse_render(input, "render")?)),
        Some("renderBatch") => {
            typed_field(input, "repeatOrder", "renderBatch", |v| matches!(v.as_str(), Some("sequential" | "interleaved")))?;
            let root_policy = parse_engine_policy(input, "renderBatch")?;
            parse_recycle_every(input, "renderBatch")?;
            let docs = input.get("documents").and_then(|v| v.as_array())
                .ok_or_else(|| fail("renderBatch", "renderBatch requires a non-empty documents array"))?;
            if docs.is_empty() {
                return Err(fail("renderBatch", "renderBatch requires a non-empty documents array"));
            }
            let mut out = Vec::new();
            for (index, d) in docs.iter().enumerate() {
                // The renderer stamps the operation into the document it is
                // given, and stamping a NUMBER is a panic, not an error: a
                // caller that sends a number instead of a job would take the
                // worker down. Every entry is proved to be an object first.
                if !d.is_object() {
                    return Err(fail(
                        "renderBatch",
                        format!("documents[{index}] must be a job object"),
                    ));
                }
                let mut d = d.clone();
                d["contractVersion"] = serde_json::json!(CONTRACT_VERSION);
                d["operation"] = serde_json::json!("render");
                let mut document = parse_render(&d, "renderBatch")?;
                document.engine_policy = document.engine_policy.inherit(root_policy);
                out.push(document);
            }
            Ok(Job::Batch(out))
        }
        Some("repeat") => {
            let repeat = repeat_fields(input)?;
            if repeat_file_opt_in(repeat)? {
                return Err(YamPdfError::new(
                    crate::contract::errors_constant::UNSUPPORTED_CAPABILITY,
                    "repeat",
                    "file-backed repeat requires the local worker",
                ));
            }
            let count = repeat_count(repeat)?;
            validate_byte_repeat(input, count)?;
            Ok(Job::RepeatCount { source: repeat_source(input)?, count })
        }
        Some("compose") => {
            typed_field(input, "inputs", "compose", |v| v.is_array())?;
            typed_field(input, "sheet", "compose", |v| v.is_array() || v.is_string())?;
            let inputs = input.get("inputs").and_then(|v| v.as_array())
                .filter(|a| !a.is_empty() && a.iter().all(|p| p.is_string()))
                .ok_or_else(|| fail("compose", "compose requires a non-empty inputs array of PDF paths"))?;
            let _ = inputs;
            let sheet = input.get("sheet").ok_or_else(|| fail("compose", "compose requires a sheet"))?;
            contract_sheet_to_pt(sheet)?;
            compose_offsets_pt(input)?;
            Ok(Job::Compose(input.clone()))
        }
        other => Err(fail(operation, format!("unsupported operation in v0 planner: {}", other.unwrap_or("")))),
    }
}


pub(crate) const REPEAT_FILE_HINT: &str =
    "use repeat.allowLargeOutput:true with outputPath for file-backed repeat";

pub(crate) struct FileRepeatRequest {
    pub source: RenderJob,
    pub count: usize,
    pub output: PathBuf,
    pub overwrite: bool,
    pub timeout: Duration,
}

fn repeat_fields(input: &Value) -> Result<&Value, YamPdfError> {
    input.get("repeat").filter(|value| value.is_object())
        .ok_or_else(|| fail("repeat", "repeat requires a repeat object"))
}

fn repeat_file_opt_in(repeat: &Value) -> Result<bool, YamPdfError> {
    typed_field(repeat, "allowLargeOutput", "repeat", Value::is_boolean)?;
    Ok(repeat["allowLargeOutput"].as_bool().unwrap_or(false))
}

fn repeat_count(repeat: &Value) -> Result<u64, YamPdfError> {
    typed_field(repeat, "count", "repeat", Value::is_u64)?;
    typed_field(repeat, "data", "repeat", Value::is_array)?;
    typed_field(repeat, "template", "repeat", Value::is_string)?;
    let count = repeat["count"].as_u64().filter(|count| *count >= 1);
    let has_data = repeat["data"].is_array();
    if count.is_some() == has_data {
        return Err(fail("repeat", "repeat needs exactly one of count / data+template"));
    }
    count.ok_or_else(|| YamPdfError::new(
        crate::contract::errors_constant::UNSUPPORTED_CAPABILITY,
        "repeat",
        "data+template repeat runs in the host SDK (callback never ships to the core); use the host adapter",
    ))
}

fn repeat_source(input: &Value) -> Result<RenderJob, YamPdfError> {
    if input.get("html").is_none() && input.get("htmlFile").is_none() {
        return Err(fail("repeat", "repeat count requires an identical source (html/htmlFile)"));
    }
    parse_render(input, "repeat")
}

fn validate_byte_repeat(input: &Value, count: u64) -> Result<(), YamPdfError> {
    if count > REPEAT_PAGE_LIMIT as u64 {
        return Err(fail("repeat", format!(
            "the count is too large: {count} (the maximum is {REPEAT_PAGE_LIMIT}); {REPEAT_FILE_HINT}"
        )));
    }
    if ["outputPath", "overwrite", "deadlineMs"].iter().any(|field| input.get(field).is_some()) {
        return Err(fail("repeat", format!(
            "outputPath, overwrite and deadlineMs require opt-in; {REPEAT_FILE_HINT}"
        )));
    }
    Ok(())
}

/// Check a worker repeat before engine resolution. File routes have their
/// own validated output contract and never reach the byte-returning planner.
pub(crate) fn file_repeat_request(input: &Value) -> Result<Option<FileRepeatRequest>, YamPdfError> {
    let repeat = repeat_fields(input)?;
    let file_output = repeat_file_opt_in(repeat)?;
    let count = repeat_count(repeat)?;
    if !file_output {
        validate_byte_repeat(input, count)?;
        return Ok(None);
    }
    if repeat.get("template").is_some() {
        return Err(fail("repeat", "file-backed repeat requires one identical source and no host template"));
    }
    let file_limit = crate::pdf::pdf_service::LargeRepeatLimits::default().max_pages as u64;
    let count = usize::try_from(count).ok().filter(|count| (*count as u64) <= file_limit)
        .ok_or_else(|| fail("repeat", format!("file-backed repeat count {count} exceeds its page limit of {file_limit}")))?;
    let output = input.get("outputPath").and_then(Value::as_str)
        .filter(|path| !path.trim().is_empty() && path.len() <= 4096 && !path.contains('\0'))
        .ok_or_else(|| fail("repeat", "file-backed repeat requires a nonempty outputPath of at most 4096 bytes without NUL"))?;
    typed_field(input, "overwrite", "repeat", Value::is_boolean)?;
    let overwrite = input["overwrite"].as_bool().unwrap_or(false);
    let max_deadline_ms = embedded_job_schema()["properties"]["deadlineMs"]["maximum"].as_u64()
        .expect("deadlineMs declares a maximum duration");
    let deadline_ms = match input.get("deadlineMs") {
        None => max_deadline_ms,
        Some(value) => value.as_u64().filter(|time| (1..=max_deadline_ms).contains(time))
            .ok_or_else(|| fail("repeat", format!("deadlineMs must be 1 to {max_deadline_ms}")))?,
    };
    Ok(Some(FileRepeatRequest {
        source: repeat_source(input)?,
        count,
        output: PathBuf::from(output),
        overwrite,
        timeout: Duration::from_millis(deadline_ms),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rejects_bad_contract_version() {
        let e = validate_job(&json!({"contractVersion": 1, "operation": "render", "html": "<p>x</p>"})).unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
    }

    #[test]
    fn rejects_both_html_and_file() {
        let e = validate_job(&json!({"contractVersion": 0, "operation": "render", "html": "a", "htmlFile": "b"})).unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
    }

    #[test]
    fn accepts_label_job() {
        let j = validate_job(&json!({"contractVersion": 0, "operation": "render", "html": "<h1>A</h1>", "size": ["100mm", "50mm"]})).unwrap();
        match j {
            Job::Render(r) => assert_eq!(size_mm(&r).unwrap(), Some([100.0, 50.0])),
            _ => panic!("expected render"),
        }
    }

    #[test]
    fn units_match_ts_oracle() {
        assert_eq!(length_to_mm("10cm").unwrap(), 100.0);
        assert_eq!(length_to_mm("1in").unwrap(), 25.4);
        assert!((length_to_mm("72pt").unwrap() - 25.4).abs() < 1e-9);
        assert!(length_to_mm("10px").is_err());
        assert!(length_to_mm("mm").is_err());
    }

    #[test]
    fn repeat_count_is_bounded_before_engine_startup() {
        let job = |count: Value| json!({
            "contractVersion": 0, "operation": "repeat", "html": "<p>x</p>",
            "repeat": { "count": count }
        });
        let accepted = validate_job(&job(json!(REPEAT_PAGE_LIMIT))).unwrap();
        assert!(matches!(accepted, Job::RepeatCount { count, .. } if count == REPEAT_PAGE_LIMIT as u64));
        for count in [json!(0), json!(1.5), json!(REPEAT_PAGE_LIMIT + 1), json!(200_000)] {
            let error = validate_job(&job(count)).unwrap_err();
            assert_eq!(error.code, INVALID_INPUT);
        }
    }

    #[test]
    fn repeat_count_requires_source() {
        let e = validate_job(&json!({"contractVersion": 0, "operation": "repeat", "repeat": {"count": 3}})).unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
        let ok = validate_job(&json!({"contractVersion": 0, "operation": "repeat", "html": "<p>x</p>", "repeat": {"count": 3}})).unwrap();
        assert!(matches!(ok, Job::RepeatCount { count: 3, .. }));
    }
}

#[cfg(test)]
mod render_source_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn render_source_budget_validates_inline_bytes_before_cloning_and_caps_sheet_count() {
        let limits = render_source_limits();
        let mut html = "é".repeat(limits.html_bytes / 2);
        let exact = json!({ "html": html });
        assert!(parse_render(&exact, "render").is_ok());
        drop(exact);
        html.push('x');
        assert!(parse_render(&json!({ "html": html }), "render").is_err());

        let css = json!({ "type": "css", "content": "" });
        let mut styles = vec![css.clone(); limits.stylesheets];
        assert!(parse_render(&json!({ "html": "", "styles": styles }), "render").is_ok());
        styles.push(css);
        assert!(parse_render(&json!({ "html": "", "styles": styles }), "render").is_err());
    }
}
