//! YamPdf core — ONE Rust implementation compiled once per platform.
//!
//! The architecture from day one (ADR-004/005): this crate owns the neutral
//! contract v0, the CDP render session over the pinned headless engine, PDF
//! operations (lopdf), imposition, atomic save, styles and the framed worker
//! transport. Every language binding is a thin adapter over the C ABI or the
//! worker binary — there is no second implementation. Executable verification:
//! the shared neutral fixtures (fixtures/contract/cases.json) + qpdf oracle.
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

/// High-level safe API (Rust adapters / crates.io surface): delegates to the
/// planner (render / renderBatch / repeat-count / compose).
pub fn render_json(job_json: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let opts = planner_service::PlannerOptions { chrome: chrome.map(String::from), recycle_every: None };
    planner_service::execute_json(job_json, &opts)
}