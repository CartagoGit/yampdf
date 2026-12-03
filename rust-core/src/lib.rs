//! YamPdf core (Rust) — roadmap S10 vertical slice.
//!
//! The committed production architecture: ONE core compiled once per
//! platform, thin per-language adapters over the C ABI (ADR-004/005).
//! This crate mirrors the provisional TS oracle's neutral contract v0 and
//! the proven CDP render session; parity is tested against the same neutral
//! fixtures (fixtures/contract/cases.json).
//!
//! Module naming follows the repo-wide convention (policy §3.1): Rust cannot
//! use dots in module names, so the pertinent format is {name}_{type}.rs.

pub mod errors_constant;
pub mod job_contract;
pub mod engine_service;
pub mod render_service;
pub mod capi_service;
pub mod pdf_service;
pub mod save_service;
pub mod styles_service;
pub mod planner_service;

pub use errors_constant::YamPdfError;
pub use job_contract::{validate_job, Job, RenderJob};
pub use planner_service::{execute, execute_json, PlannerOptions};

/// High-level safe API (Rust adapters / crates.io surface): render a neutral
/// job JSON to PDF bytes. repeat-count returns the single source PDF here;
/// N-up concatenation stays on the proven PDF backend (no browser per item).
pub fn render_json(job_json: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let input: serde_json::Value = serde_json::from_str(job_json)
        .map_err(|e| YamPdfError::new(errors_constant::INVALID_INPUT, "render", format!("bad job json: {e}")))?;
    let job = validate_job(&input)?;
    let doc = match job {
        Job::Render(r) => r,
        Job::RepeatCount { source, .. } => source,
        Job::Batch(mut b) if b.len() == 1 => b.remove(0),
        _ => {
            return Err(YamPdfError::new(
                errors_constant::UNSUPPORTED_CAPABILITY,
                "render",
                "this S10 slice renders one document per call; batch concat stays on the PDF backend",
            ))
        }
    };
    let staging = render_service::staging_dir()?;
    let result = (|| {
        let html_path = render_service::stage_html(&doc, &staging)?;
        let mut session = render_service::RenderSession::start(chrome, 30000)?;
        let opts = render_service::render_options(&doc)?;
        let pdf = session.render(&html_path, &opts);
        session.close();
        pdf
    })();
    let _ = std::fs::remove_dir_all(&staging);
    result
}