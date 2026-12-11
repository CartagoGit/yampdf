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
