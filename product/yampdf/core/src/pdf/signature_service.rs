//! Bounded extraction of the exact signed ranges for detached PDF CMS.

use std::ops::Range;

use crate::YamPdfError;

const MAX_CMS_BYTES: usize = 1024 * 1024;

/// The exact input to a detached CMS verifier. Parsing the envelope does not
/// establish the signer's identity, certificate trust, or document integrity.
#[derive(Debug)]
pub struct DetachedPdfSignature<'a> {
    pub signed_parts: [&'a [u8]; 2],
    pub cms_der: &'a [u8],
    pub signed_revision_len: usize,
}

impl<'a> DetachedPdfSignature<'a> {
    /// `contents_token` identifies the location of the parsed signature's own
    /// hexadecimal Contents token, including delimiters. Callers must locate
    /// it in the source revision, rather than searching for matching bytes.
    pub fn from_token(
        pdf: &'a [u8],
        byte_range: [i64; 4],
        contents_token: Range<usize>,
        parsed_contents: &'a [u8],
    ) -> Result<Self, YamPdfError> {
        let [first_offset, first_len, second_offset, second_len] = byte_range;
        let first_len = positive_offset(first_len)?;
        let second_offset = positive_offset(second_offset)?;
        let second_len = positive_offset(second_len)?;
        let signed_revision_len = second_offset.checked_add(second_len)
            .filter(|&end| end <= pdf.len())
            .ok_or_else(|| invalid("ByteRange exceeds the PDF length"))?;
        if first_offset != 0 || first_len >= second_offset
            || contents_token != (first_len..second_offset)
        {
            return Err(invalid("ByteRange must cover the revision except for its Contents token"));
        }
        verify_contents_token(&pdf[contents_token], parsed_contents)?;
        Ok(Self {
            signed_parts: [&pdf[..first_len], &pdf[second_offset..signed_revision_len]],
            cms_der: unpadded_cms(parsed_contents)?,
            signed_revision_len,
        })
    }
}

fn invalid(message: &'static str) -> YamPdfError {
    YamPdfError::new("PDF_INVALID", "verifySignatures", message)
}

fn positive_offset(value: i64) -> Result<usize, YamPdfError> {
    usize::try_from(value).ok().filter(|&value| value != 0)
        .ok_or_else(|| invalid("ByteRange positions and lengths must be positive after the first offset"))
}

fn hex_digit(value: u8) -> Option<u8> {
    match value {
        b'0'..=b'9' => Some(value - b'0'),
        b'A'..=b'F' => Some(value - b'A' + 10),
        b'a'..=b'f' => Some(value - b'a' + 10),
        _ => None,
    }
}

fn verify_contents_token(token: &[u8], parsed: &[u8]) -> Result<(), YamPdfError> {
    if parsed.len() > MAX_CMS_BYTES || token.len() > 2 * MAX_CMS_BYTES + 2 {
        return Err(invalid("PDF signature Contents exceeds the supported size"));
    }
    let body = token.strip_prefix(b"<").and_then(|token| token.strip_suffix(b">"))
        .ok_or_else(|| invalid("PDF signature Contents must be one hexadecimal token"))?;
    let mut digits = body.iter().copied()
        .filter(|byte| !matches!(byte, 0 | 9 | 10 | 12 | 13 | 32));
    for &byte in parsed {
        if digits.next().and_then(hex_digit) != Some(byte >> 4)
            || digits.next().and_then(hex_digit) != Some(byte & 0x0f)
        {
            return Err(invalid("PDF signature token differs from parsed Contents"));
        }
    }
    if digits.next().is_some() {
        return Err(invalid("PDF signature Contents includes additional hexadecimal data"));
    }
    Ok(())
}

fn unpadded_cms(contents: &[u8]) -> Result<&[u8], YamPdfError> {
    let Some((&0x30, encoded)) = contents.split_first() else {
        return Err(invalid("Detached CMS must be a DER sequence"));
    };
    let Some((&length, tail)) = encoded.split_first() else {
        return Err(invalid("Detached CMS has a truncated DER length"));
    };
    let (length_bytes, body_length) = if length < 128 {
        (0, usize::from(length))
    } else {
        let count = usize::from(length & 0x7f);
        let bytes = tail.get(..count).filter(|bytes| (1..=3).contains(&bytes.len()))
            .ok_or_else(|| invalid("Detached CMS has an unsupported DER length"))?;
        let body_length = bytes.iter().fold(0usize, |length, &byte| (length << 8) | usize::from(byte));
        if bytes[0] == 0 || body_length < 128 {
            return Err(invalid("Detached CMS has a noncanonical DER length"));
        }
        (count, body_length)
    };
    let end = 2 + length_bytes + body_length;
    let Some((der, padding)) = contents.split_at_checked(end) else {
        return Err(invalid("Detached CMS has a truncated DER sequence"));
    };
    if body_length == 0 || padding.iter().any(|&byte| byte != 0) {
        return Err(invalid("Detached CMS has an empty sequence or nonzero padding"));
    }
    Ok(der)
}
