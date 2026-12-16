#![cfg(feature = "pdf-signatures")]

//! Synthetic opt-in signing tests. All identities and private keys are created
//! in memory for this test process and are never written to fixtures.

use lopdf::{dictionary, Document, Object};
use openssl::{
    asn1::Asn1Time,
    bn::BigNum,
    cms::{CMSOptions, CmsContentInfo},
    hash::MessageDigest,
    pkey::{PKey, Private},
    rsa::Rsa,
    x509::{X509NameBuilder, X509},
};
use yampdf::{
    pdf::signature_cms_service::verify_detached_cms,
    pdf::signature_service::DetachedPdfSignature,
    pdf_signer::{
        sign_certification, sign_predeclared_approval, ApprovalAuthorization, ExternalCmsSigner,
        SignerAuthorization,
    },
    YamPdfError,
};

struct TestIdentity {
    cert: X509,
    key: PKey<Private>,
    pem: Vec<u8>,
    fingerprint: [u8; 32],
}

struct TestSigner {
    cert: X509,
    key: PKey<Private>,
}

impl TestIdentity {
    fn create(serial: u32) -> Self {
        let key = PKey::from_rsa(Rsa::generate(2048).unwrap()).unwrap();
        let mut name = X509NameBuilder::new().unwrap();
        name.append_entry_by_text("CN", &format!("YamPdf synthetic signer {serial}"))
            .unwrap();
        let name = name.build();
        let mut builder = X509::builder().unwrap();
        builder.set_version(2).unwrap();
        builder
            .set_serial_number(&BigNum::from_u32(serial).unwrap().to_asn1_integer().unwrap())
            .unwrap();
        builder.set_subject_name(&name).unwrap();
        builder.set_issuer_name(&name).unwrap();
        builder.set_pubkey(&key).unwrap();
        let not_before = Asn1Time::days_from_now(0).unwrap();
        let not_after = Asn1Time::days_from_now(3).unwrap();
        builder.set_not_before(&not_before).unwrap();
        builder.set_not_after(&not_after).unwrap();
        builder.sign(&key, MessageDigest::sha256()).unwrap();
        let cert = builder.build();
        let pem = cert.to_pem().unwrap();
        let fingerprint = cert
            .digest(MessageDigest::sha256())
            .unwrap()
            .as_ref()
            .try_into()
            .unwrap();
        Self {
            cert,
            key,
            pem,
            fingerprint,
        }
    }

    fn signer(&self) -> TestSigner {
        TestSigner {
            cert: self.cert.clone(),
            key: self.key.clone(),
        }
    }

    fn authorization<'a>(&self, roots: &'a [&'a [u8]]) -> SignerAuthorization<'a> {
        SignerAuthorization {
            expected_sha256_fingerprint: self.fingerprint,
            trust_anchors_pem: roots,
            reserved_cms_bytes: 16 * 1024,
        }
    }
}

impl ExternalCmsSigner for TestSigner {
    fn sign_detached(&mut self, signed_bytes: &[u8]) -> Result<Vec<u8>, YamPdfError> {
        let cms = CmsContentInfo::sign(
            Some(&self.cert),
            Some(&self.key),
            None,
            Some(signed_bytes),
            CMSOptions::BINARY | CMSOptions::DETACHED,
        )
        .map_err(|_| YamPdfError::new("IO_ERROR", "testSigner", "synthetic CMS signing failed"))?;
        cms.to_der().map_err(|_| {
            YamPdfError::new("IO_ERROR", "testSigner", "synthetic CMS encoding failed")
        })
    }
}

fn unsigned_pdf() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let pages = doc.new_object_id();
    let page = doc.new_object_id();
    let catalog = doc.new_object_id();
    doc.objects.insert(
        page,
        dictionary! {
            "Type" => "Page", "Parent" => pages,
            "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
            "Resources" => dictionary! {},
        }
        .into(),
    );
    doc.objects.insert(
        pages,
        dictionary! { "Type" => "Pages", "Kids" => vec![Object::Reference(page)], "Count" => 1 }
            .into(),
    );
    doc.objects.insert(
        catalog,
        dictionary! { "Type" => "Catalog", "Pages" => pages }.into(),
    );
    doc.trailer.set("Root", catalog);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

fn signature_ids(pdf: &[u8]) -> Vec<(u32, u16)> {
    let doc = Document::load_mem(pdf).unwrap();
    let acroform = doc
        .catalog()
        .unwrap()
        .get_deref(b"AcroForm", &doc)
        .unwrap()
        .as_dict()
        .unwrap();
    acroform
        .get_deref(b"Fields", &doc)
        .unwrap()
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|field| {
            let (_, field) = doc.dereference(field).unwrap();
            field
                .as_dict()
                .unwrap()
                .get(b"V")
                .ok()
                .and_then(|value| value.as_reference().ok())
        })
        .collect()
}

fn verify_all(pdf: &[u8], roots: &[&[u8]]) -> Vec<(usize, [u8; 32])> {
    let doc = Document::load_mem(pdf).unwrap();
    signature_ids(pdf)
        .into_iter()
        .map(|id| {
            let extracted = DetachedPdfSignature::from_document(pdf, &doc, id).unwrap();
            let verified = verify_detached_cms(&extracted, roots).unwrap();
            assert!(verified.cryptographically_valid);
            assert_eq!(verified.trusted_chain, Some(true));
            (
                extracted.signed_revision_len,
                verified.signer_certificate_fingerprints[0],
            )
        })
        .collect()
}

#[test]
fn certification_and_predeclared_approval_append_verified_revisions() {
    let source = unsigned_pdf();
    let certifier = TestIdentity::create(1001);
    let approver = TestIdentity::create(1002);
    let cert_roots = [certifier.pem.as_slice()];
    let cert_authorization = certifier.authorization(&cert_roots);
    let mut cert_signer = certifier.signer();
    let certification = sign_certification(&source, &cert_authorization, &mut cert_signer).unwrap();
    assert!(certification.as_bytes().starts_with(&source));
    assert_eq!(
        certification.signed_revision_len,
        certification.as_bytes().len()
    );
    assert_eq!(
        certification.signer_sha256_fingerprint,
        certifier.fingerprint
    );
    let first = verify_all(certification.as_bytes(), &[certifier.pem.as_slice()]);
    assert_eq!(
        first,
        vec![(certification.as_bytes().len(), certifier.fingerprint)]
    );

    let prior = ApprovalAuthorization {
        expected_certified_pdf_sha256: certification.revision_sha256,
        expected_certifier_sha256_fingerprint: certifier.fingerprint,
        certifier_trust_anchors_pem: &cert_roots,
    };
    let mut unexpected_callback =
        |_: &[u8]| panic!("same signer must be rejected before external signing");
    let wrong = sign_predeclared_approval(
        certification.as_bytes(),
        &prior,
        &cert_authorization,
        &mut unexpected_callback,
    )
    .unwrap_err();
    assert_eq!(wrong.code, "SECURITY_POLICY");

    let approval_roots = [certifier.pem.as_slice(), approver.pem.as_slice()];
    let approval_authorization = approver.authorization(&approval_roots);
    let mut approval_signer = approver.signer();
    let approval = sign_predeclared_approval(
        certification.as_bytes(),
        &prior,
        &approval_authorization,
        &mut approval_signer,
    )
    .unwrap();
    assert!(approval.as_bytes().starts_with(certification.as_bytes()));
    assert_eq!(approval.signed_revision_len, approval.as_bytes().len());
    let verified = verify_all(
        approval.as_bytes(),
        &[certifier.pem.as_slice(), approver.pem.as_slice()],
    );
    assert_eq!(
        verified,
        vec![
            (certification.as_bytes().len(), certifier.fingerprint),
            (approval.as_bytes().len(), approver.fingerprint),
        ]
    );

    let folder =
        std::env::temp_dir().join(format!("yampdf-signed-publication-{}", std::process::id()));
    std::fs::create_dir(&folder).unwrap();
    let target = folder.join("signed.pdf");
    let filename = target.to_str().unwrap();
    let no_clobber = yampdf::io::save_service::SaveOptions { overwrite: false };
    certification.save(filename, &no_clobber).unwrap();
    assert_eq!(
        approval.save(filename, &no_clobber).unwrap_err().code,
        "IO_ERROR"
    );
    assert_eq!(std::fs::read(&target).unwrap(), certification.as_bytes());
    approval
        .save(
            filename,
            &yampdf::io::save_service::SaveOptions { overwrite: true },
        )
        .unwrap();
    assert_eq!(std::fs::read(&target).unwrap(), approval.as_bytes());
    assert_eq!(std::fs::read_dir(&folder).unwrap().count(), 1);
    std::fs::remove_dir_all(folder).unwrap();
}

#[test]
fn approval_refuses_an_external_change_before_invoking_the_signer() {
    let certifier = TestIdentity::create(2001);
    let approver = TestIdentity::create(2002);
    let source = unsigned_pdf();
    let cert_roots = [certifier.pem.as_slice()];
    let cert_authorization = certifier.authorization(&cert_roots);
    let mut cert_signer = certifier.signer();
    let certification = sign_certification(&source, &cert_authorization, &mut cert_signer).unwrap();
    let mut changed = certification.as_bytes().to_vec();
    changed.push(b'\n');
    let prior = ApprovalAuthorization {
        expected_certified_pdf_sha256: certification.revision_sha256,
        expected_certifier_sha256_fingerprint: certifier.fingerprint,
        certifier_trust_anchors_pem: &cert_roots,
    };
    let mut called = false;
    let mut signer = |_: &[u8]| {
        called = true;
        Ok(vec![0x30, 0x00])
    };
    let approval_roots = [approver.pem.as_slice()];
    let approval_authorization = approver.authorization(&approval_roots);
    let result = sign_predeclared_approval(&changed, &prior, &approval_authorization, &mut signer);
    assert_eq!(result.unwrap_err().code, "SECURITY_POLICY");
    assert!(!called);
}

#[test]
fn certification_rejects_an_existing_signature_or_oversized_reservation() {
    let signed = include_bytes!("fixtures/signatures/certification.pdf");
    let identity = TestIdentity::create(3001);
    let roots = [identity.pem.as_slice()];
    let authorization = identity.authorization(&roots);
    let mut signer = identity.signer();
    let err = sign_certification(signed, &authorization, &mut signer).unwrap_err();
    assert_eq!(err.code, "SECURITY_POLICY");

    let mut authorization = identity.authorization(&roots);
    authorization.reserved_cms_bytes = 1024 * 1024;
    let err = sign_certification(&unsigned_pdf(), &authorization, &mut signer).unwrap_err();
    assert_eq!(err.code, "PDF_INVALID");
}

#[test]
fn requires_explicit_trust_before_calling_an_external_signer() {
    let identity = TestIdentity::create(4001);
    let auth = identity.authorization(&[]);
    let mut unexpected =
        |_: &[u8]| panic!("missing trust must be rejected before external signing");
    let failure = sign_certification(&unsigned_pdf(), &auth, &mut unexpected).unwrap_err();
    assert_eq!(failure.code, "SECURITY_POLICY");
}
