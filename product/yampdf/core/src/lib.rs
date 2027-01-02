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

// Architectural domains — each folder owns one responsibility (policy §3.1
// naming: Rust module identifiers cannot contain points, so {name}_{type}.rs).
pub mod abi;
pub mod contract;
pub mod engine;
pub mod io;
pub mod pdf;
#[cfg(feature = "pdf-signatures")]
pub use pdf::pdf_signer;
pub mod render;
pub mod styles;
pub mod transport;

// Stable public paths: consumers use yampdf::job_contract, yampdf::pdf_service,
// etc. regardless of the internal domain layout.
pub use contract::{errors_constant, job_contract};
pub use engine::{engine_manager_service, engine_service};
pub use render::{planner_service, render_service};
pub use pdf::{compose_service, pdf_service};
pub use io::save_service;
pub use styles::styles_service;
pub use transport::worker_service;
pub use transport::signer_registry_service::{SignerRegistry, SignerRegistryBuilder};
pub use abi::capi_service;

pub use errors_constant::YamPdfError;
pub use job_contract::{validate_job, Job, RenderJob};
pub use planner_service::{execute, execute_json, PlannerOptions};
pub use engine::engine_service::ApprovedEngine;

use std::path::PathBuf;

/// High-level safe API (Rust adapters / crates.io surface): delegates to the
/// planner (render / renderBatch / repeat-count / compose).
pub fn render_json(job_json: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let opts = planner_service::PlannerOptions {
        chrome: chrome.map(|c| ApprovedEngine::explicitly_approved(PathBuf::from(c))),
        recycle_every: None,
    };
    planner_service::execute_json(job_json, &opts)
}
