//! Trusted, in-process signer aliases supplied by an embedding application.
//!
//! The worker job protocol carries aliases only. It never carries signing
//! keys, trust configuration, file paths to configuration, or commands.

#[cfg(feature = "pdf-signatures")]
use std::{cell::RefCell, collections::HashMap};

#[cfg(feature = "pdf-signatures")]
use crate::contract::errors_constant::YamPdfError;
#[cfg(feature = "pdf-signatures")]
use crate::contract::job_contract::signature_signing_limits;

#[cfg(feature = "pdf-signatures")]
use openssl::x509::X509;
#[cfg(feature = "pdf-signatures")]
use sha2::{Digest, Sha256};
#[cfg(feature = "pdf-signatures")]
use crate::pdf::pdf_signer::{
    sign_certification, sign_predeclared_approval, ApprovalAuthorization,
    ExternalCmsSigner, SignerAuthorization, SignedPdf,
};

#[cfg(feature = "pdf-signatures")]
struct AuthorizedSigner {
    expected_sha256_fingerprint: [u8; 32],
    trust_anchors_pem: Vec<Vec<u8>>,
    reserved_cms_bytes: usize,
    signer: RefCell<Box<dyn ExternalCmsSigner>>,
}

/// Mutable construction interface for the trusted application.
#[derive(Default)]
pub struct SignerRegistryBuilder {
    #[cfg(feature = "pdf-signatures")]
    aliases: HashMap<String, AuthorizedSigner>,
}

/// Immutable alias and authorization set installed before worker dispatch.
/// Signer implementations may maintain private session state internally, but
/// a job cannot add, replace, authorize, or inspect any alias.
#[derive(Default)]
pub struct SignerRegistry {
    #[cfg(feature = "pdf-signatures")]
    aliases: HashMap<String, AuthorizedSigner>,
}

impl SignerRegistryBuilder {
    pub fn new() -> Self { Self::default() }

    /// Register an operator-authorized signer callback. The trusted embedder
    /// must derive the expected fingerprint from its authorized signer
    /// configuration before registration. Its key operation remains behind
    /// the callback; returned CMS is checked against this identity and the
    /// explicit roots before publication.
    #[cfg(feature = "pdf-signatures")]
    pub fn register<S: ExternalCmsSigner + 'static>(
        &mut self,
        alias: &str,
        expected_sha256_fingerprint: [u8; 32],
        trust_anchors_pem: Vec<Vec<u8>>,
        reserved_cms_bytes: usize,
        signer: S,
    ) -> Result<(), YamPdfError> {
        let limits = signature_signing_limits();
        validate_alias(alias, limits.signer_alias_bytes)?;
        if self.aliases.contains_key(alias) {
            return Err(policy("signer alias is already registered"));
        }
        let total_roots = trust_anchors_pem.iter().try_fold(0usize, |total, pem| total.checked_add(pem.len()));
        if trust_anchors_pem.is_empty()
            || trust_anchors_pem.len() > limits.trust_anchors
            || trust_anchors_pem.iter().any(|pem| pem.is_empty() || pem.len() > limits.trust_anchor_pem_bytes || X509::from_pem(pem).is_err())
            || total_roots.is_none_or(|total| total > limits.aggregate_trust_anchor_pem_bytes)
            || expected_sha256_fingerprint == [0; 32]
        {
            return Err(policy("signer alias identity or explicit trust anchors are invalid"));
        }
        if !(limits.minimum_reserved_cms_bytes..=limits.maximum_reserved_cms_bytes).contains(&reserved_cms_bytes) {
            return Err(policy("signer alias has an invalid CMS reservation"));
        }
        self.aliases.insert(alias.to_owned(), AuthorizedSigner {
            expected_sha256_fingerprint,
            trust_anchors_pem,
            reserved_cms_bytes,
            signer: RefCell::new(Box::new(signer)),
        });
        Ok(())
    }

    pub fn build(self) -> SignerRegistry {
        #[cfg(feature = "pdf-signatures")]
        { return SignerRegistry { aliases: self.aliases }; }
        #[cfg(not(feature = "pdf-signatures"))]
        { SignerRegistry::default() }
    }
}

impl SignerRegistry {
    pub fn empty() -> Self { Self::default() }

    pub fn is_empty(&self) -> bool {
        #[cfg(feature = "pdf-signatures")]
        { self.aliases.is_empty() }
        #[cfg(not(feature = "pdf-signatures"))]
        { true }
    }

    #[cfg(feature = "pdf-signatures")]
    pub(crate) fn contains_alias(&self, alias: &str) -> bool { self.aliases.contains_key(alias) }

    #[cfg(feature = "pdf-signatures")]
    pub(crate) fn certify(&self, alias: &str, pdf: &[u8]) -> Result<SignedPdf, YamPdfError> {
        let signer = self.aliases.get(alias).ok_or_else(|| policy("signer alias is not authorized"))?;
        let roots: Vec<&[u8]> = signer.trust_anchors_pem.iter().map(Vec::as_slice).collect();
        let mut callback = signer.signer.try_borrow_mut().map_err(|_| policy("signer alias is already in use"))?;
        let authorization = SignerAuthorization {
            expected_sha256_fingerprint: signer.expected_sha256_fingerprint,
            trust_anchors_pem: &roots,
            reserved_cms_bytes: signer.reserved_cms_bytes,
        };
        sign_certification(pdf, &authorization, &mut **callback)
    }

    #[cfg(feature = "pdf-signatures")]
    pub(crate) fn approve(
        &self,
        signer_alias: &str,
        certifier_alias: &str,
        certified_pdf: &[u8],
    ) -> Result<SignedPdf, YamPdfError> {
        if signer_alias == certifier_alias {
            return Err(policy("approval requires a distinct authorized signer"));
        }
        let certifier = self.aliases.get(certifier_alias).ok_or_else(|| policy("certifier alias is not authorized"))?;
        let expected_certifier_sha256_fingerprint = certifier.expected_sha256_fingerprint;
        let certifier_trust_anchors_pem = certifier.trust_anchors_pem.clone();
        let signer = self.aliases.get(signer_alias).ok_or_else(|| policy("signer alias is not authorized"))?;
        let certifier_roots: Vec<&[u8]> = certifier_trust_anchors_pem.iter().map(Vec::as_slice).collect();
        let signer_roots: Vec<&[u8]> = signer.trust_anchors_pem.iter().map(Vec::as_slice).collect();
        let mut callback = signer.signer.try_borrow_mut().map_err(|_| policy("signer alias is already in use"))?;
        let prior = ApprovalAuthorization {
            expected_certified_pdf_sha256: Sha256::digest(certified_pdf).into(),
            expected_certifier_sha256_fingerprint,
            certifier_trust_anchors_pem: &certifier_roots,
        };
        let authorization = SignerAuthorization {
            expected_sha256_fingerprint: signer.expected_sha256_fingerprint,
            trust_anchors_pem: &signer_roots,
            reserved_cms_bytes: signer.reserved_cms_bytes,
        };
        sign_predeclared_approval(certified_pdf, &prior, &authorization, &mut **callback)
    }
}

#[cfg(feature = "pdf-signatures")]
fn validate_alias(alias: &str, max_bytes: usize) -> Result<(), YamPdfError> {
    if alias.is_empty() || alias.len() > max_bytes
        || !alias.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
    {
        return Err(policy("signer alias exceeds its limit or contains unsupported characters"));
    }
    Ok(())
}

#[cfg(feature = "pdf-signatures")]
fn policy(message: &str) -> YamPdfError {
    YamPdfError::new("SECURITY_POLICY", "signPdf", message)
}
