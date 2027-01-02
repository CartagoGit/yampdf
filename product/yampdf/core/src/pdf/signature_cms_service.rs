//! Opt-in verification of already-extracted detached CMS signatures.

use std::ops::Range;

use foreign_types::ForeignTypeRef;
use lopdf::{Document, Object, ObjectId};
use openssl::{
    cms::{CMSOptions, CmsContentInfo},
    hash::MessageDigest,
    pkcs7::{Pkcs7, Pkcs7Flags},
    stack::Stack,
    x509::{
        store::{X509Store, X509StoreBuilder},
        X509PurposeId, X509,
    },
};

use crate::{pdf::signature_service::DetachedPdfSignature, YamPdfError};

pub const MAX_VERIFIED_CONTENT: usize = 256 * 1024 * 1024;
const MAX_DOCUMENT_SIGNATURES: usize = 64;
const MAX_DOCUMENT_SIGNED_BYTES: usize = 2 * MAX_VERIFIED_CONTENT;

extern "C" {
    fn CMS_is_detached(value: *mut openssl_sys::CMS_ContentInfo) -> std::ffi::c_int;
}

/// The detached bytes and certificate chain are verified separately. A caller
/// can compare signer fingerprints to its own authorized signer identities.
#[derive(Debug, PartialEq, Eq)]
pub struct CmsVerification {
    pub cryptographically_valid: bool,
    pub trusted_chain: Option<bool>,
    pub signer_certificate_fingerprints: Vec<[u8; 32]>,
}

/// A detached signature and the exact PDF revision it covers.
#[derive(Debug, PartialEq, Eq)]
pub struct DocumentSignatureVerification {
    pub signed_revision_bytes: usize,
    pub covers_current_revision: bool,
    pub cms: CmsVerification,
}

struct ExtractedDocumentSignature {
    id: ObjectId,
    signed_revision_bytes: usize,
    contents: Range<usize>,
    cms_der: Vec<u8>,
}

/// Verify each detached signature in oldest-to-newest signed revision order.
/// `covers_current_revision` compares the signed revision with the current
/// complete file. PDF modification permissions are a separate policy.
pub fn verify_document_signatures(
    pdf: &[u8],
    trust_anchors_pem: &[&[u8]],
) -> Result<Vec<DocumentSignatureVerification>, YamPdfError> {
    if pdf.len() > MAX_VERIFIED_CONTENT {
        return Err(error(
            "INVALID_INPUT",
            "PDF exceeds the signature verification size limit",
        ));
    }
    let doc = Document::load_mem(pdf)
        .map_err(|_| error("PDF_INVALID", "could not parse PDF signatures"))?;
    if doc.is_encrypted() || doc.xref_recovery.is_some() {
        return Err(error(
            "PDF_INVALID",
            "signature verification requires an unencrypted PDF with original cross-references",
        ));
    }
    let mut signatures = Vec::new();
    let mut signed_bytes = 0;
    for (&id, object) in &doc.objects {
        let Ok(dictionary) = object.as_dict() else {
            continue;
        };
        let is_signature = dictionary.get(b"Type").and_then(Object::as_name).ok() == Some(b"Sig");
        let has_signature_fields =
            dictionary.get(b"ByteRange").is_ok() && dictionary.get(b"Contents").is_ok();
        if !is_signature && !has_signature_fields {
            continue;
        }
        if signatures.len() == MAX_DOCUMENT_SIGNATURES {
            return Err(error(
                "INVALID_INPUT",
                "PDF exceeds the supported signature count",
            ));
        }
        let detached = DetachedPdfSignature::from_document(pdf, &doc, id)?;
        signed_bytes += verified_content_size(&detached)?;
        if signed_bytes > MAX_DOCUMENT_SIGNED_BYTES {
            return Err(error(
                "INVALID_INPUT",
                "PDF exceeds the aggregate signed-byte verification limit",
            ));
        }
        let signed_revision_bytes = detached.signed_revision_len;
        let contents = detached.signed_parts[0].len()
            ..signed_revision_bytes - detached.signed_parts[1].len();
        let mut cms_der = Vec::new();
        cms_der.try_reserve_exact(detached.cms_der.len()).map_err(|_| unavailable())?;
        cms_der.extend_from_slice(detached.cms_der);
        signatures.push(ExtractedDocumentSignature {
            id,
            signed_revision_bytes,
            contents,
            cms_der,
        });
    }
    // The byte ranges are already checked against the original xref and
    // Contents tokens. OpenSSL needs only those bytes and the CMS envelopes.
    drop(doc);

    let store = explicit_trust_store(trust_anchors_pem)?;
    signatures.sort_by_key(|record| (record.signed_revision_bytes, record.id));
    signatures
        .into_iter()
        .map(|record| {
            let detached = DetachedPdfSignature {
                signed_parts: [
                    &pdf[..record.contents.start],
                    &pdf[record.contents.end..record.signed_revision_bytes],
                ],
                cms_der: &record.cms_der,
                signed_revision_len: record.signed_revision_bytes,
            };
            Ok(DocumentSignatureVerification {
                signed_revision_bytes: record.signed_revision_bytes,
                covers_current_revision: record.signed_revision_bytes == pdf.len(),
                cms: verify_cms(&detached, store.as_ref())?,
            })
        })
        .collect()
}

/// Check detached CMS against the exact two signed ranges. Trust can be
/// enabled with explicit PEM trust roots; the system store is never loaded.
/// A valid chain confirms certificate trust under those roots, independently
/// of the application's authorization and PDF revision-change policy.
pub fn verify_detached_cms(
    signature: &DetachedPdfSignature<'_>,
    trust_anchors_pem: &[&[u8]],
) -> Result<CmsVerification, YamPdfError> {
    let store = explicit_trust_store(trust_anchors_pem)?;
    verify_cms(signature, store.as_ref())
}

fn verified_content_size(signature: &DetachedPdfSignature<'_>) -> Result<usize, YamPdfError> {
    signature.signed_parts[0]
        .len()
        .checked_add(signature.signed_parts[1].len())
        .filter(|&size| size <= MAX_VERIFIED_CONTENT)
        .ok_or_else(|| {
            error(
                "INVALID_INPUT",
                "signed bytes exceed the CMS verification limit",
            )
        })
}

fn verify_cms(
    signature: &DetachedPdfSignature<'_>,
    store: Option<&X509Store>,
) -> Result<CmsVerification, YamPdfError> {
    let size = verified_content_size(signature)?;
    let cms = CmsContentInfo::from_der(signature.cms_der)
        .map_err(|_| error("PDF_INVALID", "malformed CMS ContentInfo"))?;
    // SAFETY: OpenSSL owns the successfully parsed CMS object for this call.
    // CMS_is_detached only reads its signed-content descriptor.
    if unsafe { CMS_is_detached(cms.as_ptr()) } != 1 {
        return Err(error(
            "PDF_INVALID",
            "PDF CMS must contain detached signed content",
        ));
    }

    let mut data = Vec::new();
    data.try_reserve_exact(size).map_err(|_| unavailable())?;
    for part in signature.signed_parts {
        data.extend_from_slice(part);
    }

    let mut cms = cms;
    let detached = CMSOptions::BINARY | CMSOptions::DETACHED;
    let trusted_chain = store.map(|store| {
        cms.verify(None, Some(store), Some(&data), None, detached)
            .is_ok()
    });
    if trusted_chain != Some(true) {
        if store.is_some() {
            cms = CmsContentInfo::from_der(signature.cms_der)
                .map_err(|_| error("PDF_INVALID", "malformed CMS ContentInfo"))?;
        }
        // NOVERIFY skips only the chain check. Signed attributes and detached
        // content signatures are verified by CMS_verify.
        if cms
            .verify(
                None,
                None,
                Some(&data),
                None,
                detached | CMSOptions::NOVERIFY,
            )
            .is_err()
        {
            return Ok(CmsVerification {
                cryptographically_valid: false,
                trusted_chain: None,
                signer_certificate_fingerprints: Vec::new(),
            });
        }
    }
    let certificates = Stack::new().map_err(|_| unavailable())?;
    let signed = Pkcs7::from_der(signature.cms_der).map_err(|_| {
        error(
            "PDF_INVALID",
            "unsupported signer certificate representation",
        )
    })?;
    let signers = signed
        .signers(&certificates, Pkcs7Flags::empty())
        .map_err(|_| error("PDF_INVALID", "could not identify the verified CMS signers"))?;
    let mut fingerprints = Vec::with_capacity(signers.len());
    for signer in &signers {
        let fingerprint = signer
            .digest(MessageDigest::sha256())
            .map_err(|_| unavailable())?;
        fingerprints.push(fingerprint.as_ref().try_into().map_err(|_| unavailable())?);
    }
    if fingerprints.is_empty() {
        return Err(error(
            "PDF_INVALID",
            "the signature has no identifiable signer certificate",
        ));
    }
    Ok(CmsVerification {
        cryptographically_valid: true,
        trusted_chain,
        signer_certificate_fingerprints: fingerprints,
    })
}

fn explicit_trust_store(trust_anchors_pem: &[&[u8]]) -> Result<Option<X509Store>, YamPdfError> {
    if trust_anchors_pem.is_empty() {
        return Ok(None);
    }
    let mut store = X509StoreBuilder::new().map_err(|_| unavailable())?;
    store
        .set_purpose(X509PurposeId::ANY)
        .map_err(|_| unavailable())?;
    for &anchor in trust_anchors_pem {
        let mut certificates = X509::stack_from_pem(anchor).map_err(|_| {
            error(
                "INVALID_INPUT",
                "a configured trust anchor is not a PEM X.509 certificate",
            )
        })?;
        if certificates.len() != 1 {
            return Err(error(
                "INVALID_INPUT",
                "each trust anchor must contain exactly one PEM X.509 certificate",
            ));
        }
        store
            .add_cert(certificates.pop().expect("one trust anchor was checked"))
            .map_err(|_| {
                error(
                    "INVALID_INPUT",
                    "could not register the configured trust anchor",
                )
            })?;
    }
    Ok(Some(store.build()))
}

fn error(code: &'static str, message: &'static str) -> YamPdfError {
    YamPdfError::new(code, "verifySignatures", message)
}

fn unavailable() -> YamPdfError {
    error("IO_ERROR", "CMS verification resources are unavailable")
}

#[cfg(all(test, feature = "pdf-signatures"))]
#[test]
fn the_worker_file_limit_matches_the_native_signed_content_cap() {
    use crate::contract::job_contract::{inline_pdf_limits, signature_verification_limits};

    let limits = signature_verification_limits();
    assert_eq!(limits.file_pdf_bytes, MAX_VERIFIED_CONTENT);
    assert!(inline_pdf_limits().0.decoded_pdf_bytes < limits.file_pdf_bytes);
}
