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
pub mod worker_service;
pub mod compose_service;
pub mod engine_manager_service;

pub use errors_constant::YamPdfError;
pub use job_contract::{validate_job, Job, RenderJob};
pub use planner_service::{execute, execute_json, PlannerOptions};

/// High-level safe API (Rust adapters / crates.io surface). S11: delegates
/// to the full planner (render/batch/repeat-count/compose). The historical
/// single-document contract of S10 is preserved for render/repeat-count.
pub fn render_json(job_json: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let opts = planner_service::PlannerOptions { chrome: chrome.map(String::from), recycle_every: None };
    planner_service::execute_json(job_json, &opts)
}