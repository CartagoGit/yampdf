use yampdf::pdf::signature_service::DetachedPdfSignature;

const PDF: &[u8] = b"HEAD<30 03 02 01 00 00 00>TAILAPPEND";
const CONTENTS: &[u8] = &[0x30, 0x03, 0x02, 0x01, 0x00, 0x00, 0x00];

#[test]
fn extracts_only_the_signed_ranges_and_preserves_a_der_trailing_zero() {
    let signature = DetachedPdfSignature::from_token(PDF, [0, 4, 26, 4], 4..26, CONTENTS).unwrap();
    assert_eq!(signature.signed_parts, [b"HEAD".as_slice(), b"TAIL".as_slice()]);
    assert_eq!(signature.cms_der, &CONTENTS[..5]);
    assert_eq!(signature.signed_revision_len, 30);
    assert_eq!(&PDF[signature.signed_revision_len..], b"APPEND");
}

#[test]
fn rejects_wrong_source_offsets_and_ranges_before_verification() {
    for (range, token) in [
        ([1, 4, 26, 4], 4..26),
        ([0, 4, 26, 4], 3..26),
        ([0, 4, 26, 4], 4..25),
        ([0, 4, 26, i64::MAX], 4..26),
        ([0, 4, 26, -1], 4..26),
        ([0, 26, 4, 4], 4..26),
    ] {
        let error = DetachedPdfSignature::from_token(PDF, range, token, CONTENTS).unwrap_err();
        assert_eq!(error.code, "PDF_INVALID");
    }
}

#[test]
fn rejects_contents_mismatch_and_nonzero_padding_or_truncated_der() {
    assert!(DetachedPdfSignature::from_token(PDF, [0, 4, 26, 4], 4..26, &CONTENTS[..5]).is_err());
    for contents in [[0x30, 0x03, 0x02, 0x01, 0x00, 0x01], [0x30, 0x7f, 0x02, 0x01, 0x00, 0x00]] {
        let encoded = contents.iter().map(|byte| format!("{byte:02X}")).collect::<String>();
        let pdf = format!("HEAD<{encoded}>TAIL");
        let end = 6 + encoded.len();
        let error = DetachedPdfSignature::from_token(pdf.as_bytes(), [0, 4, end as i64, 4], 4..end, &contents).unwrap_err();
        assert_eq!(error.code, "PDF_INVALID");
    }
}

#[test]
#[ignore = "requires an independently generated pyHanko fixture and OpenSSL"]
fn pyhanko_cms_verifies_the_extracted_revision_with_explicit_trust() {
    use std::{fs, path::PathBuf, process::Command};

    let fixture = PathBuf::from(std::env::var_os("YAMPDF_SIGNATURE_FIXTURE_DIR").expect("fixture directory"));
    let pdf = fs::read(fixture.join("signed.pdf")).expect("read independent signature fixture");
    let doc = lopdf::Document::load_mem(&pdf).expect("parse signed PDF");
    let catalog = doc.catalog().unwrap();
    let perms = catalog.get_deref(b"Perms", &doc).unwrap().as_dict().unwrap();
    let signature = perms.get_deref(b"DocMDP", &doc).unwrap().as_dict().unwrap();
    let positions = signature.get(b"ByteRange").unwrap().as_array().unwrap().iter()
        .map(|value| value.as_i64().unwrap()).collect::<Vec<_>>();
    let positions: [i64; 4] = positions.try_into().expect("four ByteRange integers");
    let token = positions[1] as usize..positions[2] as usize;
    assert!(std::str::from_utf8(&pdf[token.start - 10..token.start]).unwrap().starts_with("/Contents"));
    let contents = signature.get(b"Contents").unwrap().as_str().unwrap();
    let extracted = DetachedPdfSignature::from_token(&pdf, positions, token, contents).unwrap();
    assert_eq!(extracted.signed_revision_len, pdf.len());

    fs::write(fixture.join("envelope.der"), extracted.cms_der).unwrap();
    let mut signed_data = extracted.signed_parts.concat();
    fs::write(fixture.join("revision.bin"), &signed_data).unwrap();
    let verify = |chain: &[&str]| {
        Command::new("openssl").current_dir(&fixture)
            .args(["cms", "-verify", "-binary", "-inform", "DER", "-in", "envelope.der",
                "-content", "revision.bin", "-out", "/dev/null"])
            .args(chain).output().expect("independent CMS verifier")
    };
    let trusted = ["-CAfile", "test-only-cert.pem", "-no-CApath", "-no-CAstore", "-purpose", "any"];
    let verified = verify(&trusted);
    assert!(verified.status.success(), "{}", String::from_utf8_lossy(&verified.stderr));
    assert!(verify(&["-noverify"]).status.success(), "the detached signature is cryptographically valid");
    assert!(!verify(&["-no-CAfile", "-no-CApath", "-no-CAstore"]).status.success(), "an absent trust anchor must fail");
    signed_data[0] ^= 1;
    fs::write(fixture.join("revision.bin"), signed_data).unwrap();
    assert!(!verify(&["-noverify"]).status.success(), "a single altered signed byte must fail");
}
