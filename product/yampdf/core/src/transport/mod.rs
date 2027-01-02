//! Transport domain: the framed worker protocol.
mod bulk_merge_request;
pub mod worker_service;
pub mod cli_service;

pub mod signer_registry_service;
#[cfg(all(feature = "pdf-signatures", target_os = "linux"))]
pub mod signer_config_service;

fn overwrite_flag(
    job: &serde_json::Value,
    operation: &str,
) -> Result<bool, crate::contract::errors_constant::YamPdfError> {
    use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT};
    match job.get("overwrite") {
        None => Ok(false),
        Some(value) => value.as_bool().ok_or_else(|| YamPdfError::new(INVALID_INPUT, operation, "overwrite must be boolean")),
    }
}
