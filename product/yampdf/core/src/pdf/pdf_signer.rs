//! Opt-in incremental signing with an external CMS signer callback.
//!
//! The caller configures certificate trust and the authorized signer identity.

use std::ops::Range;
use std::path::PathBuf;

use lopdf::{
    decode_text_string, dictionary, xref::XrefEntry, Dictionary, Document, IncrementalDocument, Object, ObjectId,
    StringFormat,
};
use sha2::{Digest, Sha256};

use crate::{
    contract::errors_constant::YamPdfError,
    io::save_service::{save, SaveOptions},
    pdf::{
        pdf_service::copy_unsigned_signing_form,
        signature_cms_service::{verify_detached_cms, MAX_VERIFIED_CONTENT},
        signature_service::DetachedPdfSignature,
    },
};

const MIN_RESERVED_CMS_BYTES: usize = 4096;
const MAX_RESERVED_CMS_BYTES: usize = 64 * 1024;
// The approval revision appends one bounded CMS slot and its signature data.
const APPROVAL_REVISION_HEADROOM: usize = 2 * MAX_RESERVED_CMS_BYTES + 64 * 1024;
const CERTIFICATION_REVISION_LIMIT: usize = MAX_VERIFIED_CONTENT - APPROVAL_REVISION_HEADROOM;
const BYTE_RANGE_SENTINEL: i64 = 9_876_543_210;
const APPROVAL_FIELD: &[u8] = b"YamPdfApproval";
const CERTIFICATION_FIELD: &[u8] = b"YamPdfCertification";

/// The external key boundary. The callback receives precisely the detached
/// bytes covered by ByteRange and returns a DER CMS SignedData envelope.
pub trait ExternalCmsSigner {
    fn sign_detached(&mut self, signed_bytes: &[u8]) -> Result<Vec<u8>, YamPdfError>;
}

impl<F> ExternalCmsSigner for F
where
    F: FnMut(&[u8]) -> Result<Vec<u8>, YamPdfError>,
{
    fn sign_detached(&mut self, signed_bytes: &[u8]) -> Result<Vec<u8>, YamPdfError> {
        self(signed_bytes)
    }
}

/// Signer identity and trust authorization supplied by the operator.
pub struct SignerAuthorization<'a> {
    pub expected_sha256_fingerprint: [u8; 32],
    pub trust_anchors_pem: &'a [&'a [u8]],
    /// Reserved unpadded CMS bytes; must be between 4 KiB and 64 KiB.
    pub reserved_cms_bytes: usize,
}

/// Authorization for the exact certified revision being extended.
pub struct ApprovalAuthorization<'a> {
    pub expected_certified_pdf_sha256: [u8; 32],
    pub expected_certifier_sha256_fingerprint: [u8; 32],
    pub certifier_trust_anchors_pem: &'a [&'a [u8]],
}

/// Fully verified PDF bytes. Callers can atomically publish this value only
/// after the signing function returns successfully.
#[derive(Debug)]
pub struct SignedPdf {
    bytes: Vec<u8>,
    pub signed_revision_len: usize,
    pub revision_sha256: [u8; 32],
    pub signer_sha256_fingerprint: [u8; 32],
}

impl SignedPdf {
    pub fn as_bytes(&self) -> &[u8] {
        &self.bytes
    }

    pub fn into_bytes(self) -> Vec<u8> {
        self.bytes
    }

    /// Publish this verified signed PDF as a complete atomic file.
    pub fn save(&self, path: &str, options: &SaveOptions) -> Result<PathBuf, YamPdfError> {
        save(&self.bytes, path, options)
    }
}

/// Append a certification signature to an unsigned PDF. A blank approval
/// field is created in the same revision, so one later authorized approval
/// signature can be appended without changing existing signed bytes.
pub fn sign_certification<S: ExternalCmsSigner + ?Sized>(
    input: &[u8],
    authorization: &SignerAuthorization<'_>,
    signer: &mut S,
) -> Result<SignedPdf, YamPdfError> {
    require_trust_anchors(authorization.trust_anchors_pem)?;
    check_revision_budget(
        input.len(),
        authorization.reserved_cms_bytes,
        CERTIFICATION_REVISION_LIMIT,
    )?;
    let doc = parse_signable_pdf(input)?;
    reject_existing_signatures(&doc)?;
    let form = copy_unsigned_signing_form(&doc, &[CERTIFICATION_FIELD, APPROVAL_FIELD])?
        .unwrap_or_else(|| dictionary! { "Fields" => Object::Array(Vec::new()) });
    let root = root_id(&doc)?;
    let prepared = allocate_signature_revision(
        input,
        doc,
        root,
        SignatureRevision::Certification { form },
        authorization.reserved_cms_bytes,
        CERTIFICATION_REVISION_LIMIT,
    )?;
    finalize_signature(input, prepared, authorization, signer)
}

/// Append one approval signature to the predeclared `YamPdfApproval` field of
/// an exact, trusted YamPdf certification revision. Any predecessor byte
/// change, prior approval, external incremental update, or non-P=2 DocMDP
/// certification is rejected before the callback receives signed bytes.
pub fn sign_predeclared_approval<S: ExternalCmsSigner + ?Sized>(
    certified_pdf: &[u8],
    prior: &ApprovalAuthorization<'_>,
    authorization: &SignerAuthorization<'_>,
    signer: &mut S,
) -> Result<SignedPdf, YamPdfError> {
    require_trust_anchors(prior.certifier_trust_anchors_pem)?;
    require_trust_anchors(authorization.trust_anchors_pem)?;
    if prior.expected_certifier_sha256_fingerprint == authorization.expected_sha256_fingerprint {
        return Err(policy("approval requires a different authorized signer"));
    }
    check_revision_budget(
        certified_pdf.len(),
        authorization.reserved_cms_bytes,
        MAX_VERIFIED_CONTENT,
    )?;
    if Sha256::digest(certified_pdf).as_slice() != prior.expected_certified_pdf_sha256 {
        return Err(policy(
            "certified predecessor bytes differ from the authorized revision",
        ));
    }
    let doc = parse_signable_pdf(certified_pdf)?;
    let catalog = doc
        .catalog()
        .map_err(|_| invalid("PDF catalog is missing"))?;
    let perms = catalog
        .get_deref(b"Perms", &doc)
        .map_err(|_| policy("certification permissions are missing"))?
        .as_dict()
        .map_err(|_| policy("certification permissions are malformed"))?;
    let certification_id = perms
        .get(b"DocMDP")
        .and_then(Object::as_reference)
        .map_err(|_| policy("DocMDP certification signature is missing"))?;
    if !has_form_fill_docmdp(&doc, certification_id) {
        return Err(policy(
            "certification does not permit form filling and approval signatures",
        ));
    }
    let certification = DetachedPdfSignature::from_document(certified_pdf, &doc, certification_id)?;
    if certification.signed_revision_len != certified_pdf.len() {
        return Err(policy(
            "certified PDF contains an appended or ambiguous revision",
        ));
    }
    let verified = verify_detached_cms(&certification, prior.certifier_trust_anchors_pem)?;
    if !verified.cryptographically_valid
        || verified.trusted_chain != Some(true)
        || verified.signer_certificate_fingerprints.as_slice()
            != [prior.expected_certifier_sha256_fingerprint]
    {
        return Err(policy(
            "certification signer does not match the authorized trusted identity",
        ));
    }
    let approval_id = unique_blank_approval_field(&doc)?;
    let root = root_id(&doc)?;
    let prepared = allocate_signature_revision(
        certified_pdf,
        doc,
        root,
        SignatureRevision::Approval {
            approval_field: approval_id,
        },
        authorization.reserved_cms_bytes,
        MAX_VERIFIED_CONTENT,
    )?;
    finalize_signature(certified_pdf, prepared, authorization, signer)
}

fn check_revision_budget(
    source_bytes: usize,
    reserved_cms_bytes: usize,
    max_bytes: usize,
) -> Result<(), YamPdfError> {
    if !(MIN_RESERVED_CMS_BYTES..=MAX_RESERVED_CMS_BYTES).contains(&reserved_cms_bytes) {
        return Err(invalid("CMS placeholder reservation must be 4 to 64 KiB"));
    }
    let contents_token_bytes = 2 * reserved_cms_bytes + 2;
    if source_bytes > max_bytes - contents_token_bytes {
        return Err(invalid(
            "there is no room for the signature within the revision limit",
        ));
    }
    Ok(())
}

fn parse_signable_pdf(pdf: &[u8]) -> Result<Document, YamPdfError> {
    if pdf.len() < 8 || !pdf.starts_with(b"%PDF-") || pdf.len() > MAX_VERIFIED_CONTENT {
        return Err(invalid(
            "source must be a complete PDF no larger than 256 MiB",
        ));
    }
    let last = pdf
        .iter()
        .rposition(|byte| !matches!(byte, 0 | 9 | 10 | 12 | 13 | 32))
        .ok_or_else(|| invalid("source PDF is empty"))?;
    if !pdf[..=last].ends_with(b"%%EOF") {
        return Err(invalid("source PDF does not end at a complete revision"));
    }
    let doc = Document::load_mem(pdf).map_err(|_| invalid("source PDF cannot be parsed"))?;
    if doc.is_encrypted() || doc.xref_recovery.is_some() || doc.xref_start == 0 {
        return Err(invalid(
            "encrypted, recovered, or incomplete PDFs cannot be signed",
        ));
    }
    Ok(doc)
}

fn require_trust_anchors(anchors: &[&[u8]]) -> Result<(), YamPdfError> {
    if anchors.is_empty() {
        return Err(policy(
            "at least one explicit certificate trust anchor is required",
        ));
    }
    Ok(())
}

fn root_id(doc: &Document) -> Result<ObjectId, YamPdfError> {
    doc.trailer
        .get(b"Root")
        .and_then(Object::as_reference)
        .map_err(|_| invalid("PDF trailer has no indirect catalog"))
}

fn reject_existing_signatures(doc: &Document) -> Result<(), YamPdfError> {
    let catalog = doc
        .catalog()
        .map_err(|_| invalid("PDF catalog is missing"))?;
    if catalog.has(b"Perms") {
        return Err(policy("certification requires an unsigned PDF without existing permissions"));
    }
    if doc.objects.values().any(|object| {
        let Ok(dict) = object.as_dict() else {
            return false;
        };
        dict.get(b"Type").and_then(Object::as_name).ok() == Some(b"Sig" as &[u8])
            || dict.get(b"FT").and_then(Object::as_name).ok() == Some(b"Sig" as &[u8])
            || (dict.get(b"ByteRange").is_ok() && dict.get(b"Contents").is_ok())
    }) {
        return Err(policy("source already contains a signature dictionary"));
    }
    Ok(())
}

fn unique_blank_approval_field(doc: &Document) -> Result<ObjectId, YamPdfError> {
    let catalog = doc
        .catalog()
        .map_err(|_| invalid("PDF catalog is missing"))?;
    let acroform = catalog
        .get_deref(b"AcroForm", doc)
        .map_err(|_| policy("certified approval field is missing"))?
        .as_dict()
        .map_err(|_| policy("AcroForm is malformed"))?;
    let fields = acroform
        .get_deref(b"Fields", doc)
        .map_err(|_| policy("AcroForm fields are missing"))?
        .as_array()
        .map_err(|_| policy("AcroForm fields are malformed"))?;
    let mut matches = Vec::new();
    for field in fields {
        let id = field
            .as_reference()
            .map_err(|_| policy("approval field must be an indirect object"))?;
        let field = doc
            .get_object(id)
            .and_then(Object::as_dict)
            .map_err(|_| policy("approval field is malformed"))?;
        let name = field
            .get_deref(b"T", doc)
            .and_then(decode_text_string)
            .map_err(|_| policy("approval field has no stable name"))?;
        if name.as_bytes() == APPROVAL_FIELD {
            if field.get(b"V").is_ok()
                || field.get(b"FT").and_then(Object::as_name).ok() != Some(b"Sig" as &[u8])
            {
                return Err(policy(
                    "approval field is already used or is not a signature field",
                ));
            }
            matches.push(id);
        }
    }
    if matches.len() != 1 {
        return Err(policy(
            "exactly one predeclared blank approval field is required",
        ));
    }
    Ok(matches[0])
}

fn has_form_fill_docmdp(doc: &Document, signature: ObjectId) -> bool {
    let Ok(Object::Dictionary(dict)) = doc.get_object(signature) else {
        return false;
    };
    let Ok(references) = dict.get(b"Reference").and_then(Object::as_array) else {
        return false;
    };
    references.iter().any(|reference| {
        let reference = match reference {
            Object::Reference(id) => doc.get_object(*id).ok(),
            value => Some(value),
        };
        let Some(reference) = reference.and_then(|object| object.as_dict().ok()) else {
            return false;
        };
        if reference
            .get(b"TransformMethod")
            .and_then(Object::as_name)
            .ok()
            != Some(b"DocMDP" as &[u8])
        {
            return false;
        }
        let params = match reference.get(b"TransformParams") {
            Ok(Object::Reference(id)) => doc.get_object(*id).ok(),
            Ok(value) => Some(value),
            Err(_) => None,
        };
        let Some(params) = params.and_then(|value| value.as_dict().ok()) else {
            return false;
        };
        params.get(b"P").and_then(Object::as_i64).ok() == Some(2)
    })
}

enum SignatureRevision {
    Certification { form: Dictionary },
    Approval { approval_field: ObjectId },
}

fn allocate_signature_revision(
    input: &[u8],
    doc: Document,
    root: ObjectId,
    revision: SignatureRevision,
    reserved_cms_bytes: usize,
    revision_limit: usize,
) -> Result<PreparedRevision, YamPdfError> {
    let mut incremental = IncrementalDocument::create_from(input.to_vec(), doc);
    let signature_id = incremental.new_document.new_object_id();
    let mut signature = signature_dictionary(reserved_cms_bytes);
    match revision {
        SignatureRevision::Certification { mut form } => {
            incremental
                .opt_clone_object_to_new_document(root)
                .map_err(|_| invalid("PDF catalog cannot be cloned into the new revision"))?;
            let acroform_id = incremental.new_document.new_object_id();
            let cert_field_id = incremental.new_document.new_object_id();
            let approval_field_id = incremental.new_document.new_object_id();
            let mut cert_field = dictionary! { "FT" => "Sig", "T" => literal(CERTIFICATION_FIELD), "V" => Object::Reference(signature_id) };
            cert_field.set("Ff", Object::Integer(0));
            let mut approval_field = dictionary! { "FT" => "Sig", "T" => literal(APPROVAL_FIELD) };
            approval_field.set("Ff", Object::Integer(0));
            incremental
                .new_document
                .set_object(cert_field_id, cert_field);
            incremental
                .new_document
                .set_object(approval_field_id, approval_field);
            let fields = form
                .get_mut(b"Fields")
                .and_then(Object::as_array_mut)
                .map_err(|_| invalid("validated AcroForm Fields array is missing"))?;
            fields.extend([
                Object::Reference(cert_field_id),
                Object::Reference(approval_field_id),
            ]);
            form.set("SigFlags", 3);
            incremental.new_document.set_object(acroform_id, form);
            let catalog = incremental
                .new_document
                .get_object_mut(root)
                .and_then(Object::as_dict_mut)
                .map_err(|_| invalid("PDF catalog is malformed"))?;
            catalog.set("AcroForm", Object::Reference(acroform_id));
            catalog.set(
                "Perms",
                dictionary! { "DocMDP" => Object::Reference(signature_id) },
            );
            signature.set("Reference", Object::Array(vec![dictionary! {
                "Type" => "SigRef",
                "TransformMethod" => "DocMDP",
                "TransformParams" => dictionary! { "Type" => "TransformParams", "P" => 2, "V" => "/1.2" },
            }.into()]));
        }
        SignatureRevision::Approval { approval_field } => {
            incremental
                .opt_clone_object_to_new_document(approval_field)
                .map_err(|_| policy("blank approval field cannot be cloned"))?;
            let field = incremental
                .new_document
                .get_object_mut(approval_field)
                .and_then(Object::as_dict_mut)
                .map_err(|_| policy("blank approval field is malformed"))?;
            field.set("V", Object::Reference(signature_id));
        }
    }
    incremental.new_document.set_object(signature_id, signature);
    let mut provisional = Vec::with_capacity(input.len().saturating_add(32 * 1024));
    incremental.save_to(&mut provisional).map_err(|_| {
        error(
            "IO_ERROR",
            "incremental PDF revision could not be serialized",
        )
    })?;
    if !provisional.starts_with(input) || provisional.len() > revision_limit {
        return Err(invalid(
            "incremental revision changed the predecessor or exceeded its output bound",
        ));
    }
    Ok(PreparedRevision {
        bytes: provisional,
        signature_id,
        reserved_cms_bytes,
    })
}

fn signature_dictionary(reserved: usize) -> Dictionary {
    dictionary! {
        "Type" => "Sig",
        "Filter" => "Adobe.PPKLite",
        "SubFilter" => "adbe.pkcs7.detached",
        "ByteRange" => vec![0.into(), BYTE_RANGE_SENTINEL.into(), BYTE_RANGE_SENTINEL.into(), BYTE_RANGE_SENTINEL.into()],
        "Contents" => Object::String(vec![0xA5; reserved], StringFormat::Hexadecimal),
    }
}

fn literal(value: &[u8]) -> Object {
    Object::String(value.to_vec(), StringFormat::Literal)
}

struct PreparedRevision {
    bytes: Vec<u8>,
    signature_id: ObjectId,
    reserved_cms_bytes: usize,
}

fn finalize_signature<S: ExternalCmsSigner + ?Sized>(
    input: &[u8],
    prepared: PreparedRevision,
    authorization: &SignerAuthorization<'_>,
    signer: &mut S,
) -> Result<SignedPdf, YamPdfError> {
    if authorization.trust_anchors_pem.is_empty() {
        return Err(policy(
            "signer verification requires explicit trust anchors",
        ));
    }
    if prepared.reserved_cms_bytes != authorization.reserved_cms_bytes {
        return Err(invalid(
            "CMS reservation must be between 4096 and 65536 bytes",
        ));
    }
    if !prepared.bytes.starts_with(input) {
        return Err(invalid("incremental signing changed the predecessor bytes"));
    }
    let mut output = prepared.bytes;
    let offset = {
        // The provisional parse is used only to validate and locate this
        // revision's signature object. Release its full object graph before
        // parsing the patched revision below for final ByteRange/CMS checks.
        let doc = Document::load_mem(&output)
            .map_err(|_| invalid("signature placeholder revision cannot be parsed"))?;
        match doc.reference_table.get(prepared.signature_id.0) {
            Some(XrefEntry::Normal { offset, generation })
                if *generation == prepared.signature_id.1 =>
            {
                usize::try_from(*offset)
                    .map_err(|_| invalid("signature object offset is invalid"))?
            }
            _ => {
                return Err(invalid(
                    "signature object has no direct cross-reference entry",
                ))
            }
        }
    };
    let object_end = output
        .get(offset..)
        .and_then(|tail| {
            tail.windows(6)
                .position(|window| window == b"endobj")
                .map(|index| offset + index + 6)
        })
        .ok_or_else(|| invalid("signature object is incomplete"))?;
    let object = &output[offset..object_end];
    let header = format!(
        "{} {} obj",
        prepared.signature_id.0, prepared.signature_id.1
    );
    if !object.starts_with(header.as_bytes()) {
        return Err(invalid(
            "signature object offset does not match the reserved object",
        ));
    }
    let mut content_marker = Vec::with_capacity(prepared.reserved_cms_bytes * 2 + 2);
    content_marker.push(b'<');
    for _ in 0..prepared.reserved_cms_bytes {
        content_marker.extend_from_slice(b"A5");
    }
    content_marker.push(b'>');
    let token_local = find_one(object, &content_marker).map_err(|_| {
        invalid("CMS placeholder was not serialized as one contiguous hexadecimal token")
    })?;
    let token = (offset + token_local.start)..(offset + token_local.end);
    let byte_range_marker =
        format!("/ByteRange[0 {BYTE_RANGE_SENTINEL} {BYTE_RANGE_SENTINEL} {BYTE_RANGE_SENTINEL}]");
    let byte_range_local = find_one(object, byte_range_marker.as_bytes())
        .map_err(|_| invalid("ByteRange placeholder was not serialized as expected"))?;
    let byte_range = (offset + byte_range_local.start)..(offset + byte_range_local.end);
    let second_length = output
        .len()
        .checked_sub(token.end)
        .ok_or_else(|| invalid("signature placeholder exceeds the output"))?;
    let byte_range_value = format!(
        "/ByteRange[0 {:010} {:010} {:010}]",
        token.start, token.end, second_length
    );
    if byte_range_value.len() != byte_range.len() || token.end >= output.len() {
        return Err(invalid("reserved ByteRange cannot represent this revision"));
    }
    output[byte_range].copy_from_slice(byte_range_value.as_bytes());
    let mut signed_bytes = Vec::with_capacity(token.start + second_length);
    signed_bytes.extend_from_slice(&output[..token.start]);
    signed_bytes.extend_from_slice(&output[token.end..]);
    let cms_der = signer
        .sign_detached(&signed_bytes)
        .map_err(|cause| error(cause.code, "external CMS signer refused the revision"))?;
    drop(signed_bytes);
    if cms_der.is_empty() || cms_der.len() > prepared.reserved_cms_bytes {
        return Err(invalid(
            "external CMS signature exceeds the reserved placeholder",
        ));
    }
    let contents_hex = hex_upper(&cms_der);
    let contents_start = token.start + 1;
    output[contents_start..contents_start + contents_hex.len()].copy_from_slice(&contents_hex);
    output[contents_start + contents_hex.len()..token.end - 1].fill(b'0');

    let final_doc = Document::load_mem(&output)
        .map_err(|_| invalid("signed incremental PDF cannot be parsed"))?;
    let extracted =
        DetachedPdfSignature::from_document(&output, &final_doc, prepared.signature_id)?;
    if extracted.signed_revision_len != output.len() {
        return Err(invalid(
            "generated signature does not cover the appended revision",
        ));
    }
    let verification = verify_detached_cms(&extracted, authorization.trust_anchors_pem)?;
    if !verification.cryptographically_valid
        || verification.trusted_chain != Some(true)
        || verification.signer_certificate_fingerprints.as_slice()
            != [authorization.expected_sha256_fingerprint]
    {
        return Err(policy(
            "external CMS signature does not match its explicitly authorized identity",
        ));
    }
    let signed_revision_len = extracted.signed_revision_len;
    drop(extracted);
    let revision_sha256: [u8; 32] = Sha256::digest(&output).into();
    Ok(SignedPdf {
        bytes: output,
        signed_revision_len,
        revision_sha256,
        signer_sha256_fingerprint: authorization.expected_sha256_fingerprint,
    })
}

fn find_one(haystack: &[u8], needle: &[u8]) -> Result<Range<usize>, YamPdfError> {
    let mut matches = haystack
        .windows(needle.len())
        .enumerate()
        .filter(|(_, window)| *window == needle)
        .map(|(index, _)| index);
    let start = matches
        .next()
        .ok_or_else(|| invalid("signature placeholder was not serialized"))?;
    if matches.next().is_some() {
        return Err(invalid("signature placeholder is ambiguous"));
    }
    Ok(start..start + needle.len())
}

fn hex_upper(bytes: &[u8]) -> Vec<u8> {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut output = Vec::with_capacity(bytes.len() * 2);
    for &byte in bytes {
        output.push(HEX[usize::from(byte >> 4)]);
        output.push(HEX[usize::from(byte & 0x0f)]);
    }
    output
}

fn invalid(message: &'static str) -> YamPdfError {
    error("PDF_INVALID", message)
}
fn policy(message: &'static str) -> YamPdfError {
    error("SECURITY_POLICY", message)
}
fn error(code: &'static str, message: &'static str) -> YamPdfError {
    YamPdfError::new(code, "signPdf", message)
}

#[cfg(test)]
mod size_tests {
    use super::*;

    #[test]
    fn byte_budgets_leave_space_for_approval_and_remain_within_the_cms_ceiling() {
        let source = CERTIFICATION_REVISION_LIMIT - (2 * MIN_RESERVED_CMS_BYTES + 2);
        assert!(check_revision_budget(
            source,
            MIN_RESERVED_CMS_BYTES,
            CERTIFICATION_REVISION_LIMIT
        )
        .is_ok());
        assert!(check_revision_budget(
            source + 1,
            MIN_RESERVED_CMS_BYTES,
            CERTIFICATION_REVISION_LIMIT
        )
        .is_err());
        assert!(check_revision_budget(
            CERTIFICATION_REVISION_LIMIT,
            MAX_RESERVED_CMS_BYTES,
            MAX_VERIFIED_CONTENT
        )
        .is_ok());
        assert!(check_revision_budget(
            MAX_VERIFIED_CONTENT,
            MAX_RESERVED_CMS_BYTES,
            MAX_VERIFIED_CONTENT
        )
        .is_err());
    }
}
