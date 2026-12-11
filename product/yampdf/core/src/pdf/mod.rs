//! PDF domain: structural operations and imposition (pure in-process).
pub mod compose_import_service;
pub mod compose_service;
pub mod image_dedup_service;
pub mod pdf_service;
pub mod signature_service;
#[cfg(feature = "pdf-signatures")]
pub mod signature_cms_service;
#[cfg(feature = "pdf-signatures")]
pub mod pdf_signer;
