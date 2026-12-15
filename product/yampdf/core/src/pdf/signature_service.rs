//! Bounded extraction of the exact signed ranges for detached PDF CMS.

use std::ops::Range;

use lopdf::{xref::XrefEntry, Document, ObjectId};

use crate::YamPdfError;

const MAX_CMS_BYTES: usize = 1024 * 1024;
const MAX_SIGNATURE_OBJECT_BYTES: usize = 2 * MAX_CMS_BYTES + 64 * 1024;

/// The exact input to a detached CMS verifier. Parsing the envelope does not
/// establish the signer's identity, certificate trust, or document integrity.
#[derive(Debug)]
pub struct DetachedPdfSignature<'a> {
    pub signed_parts: [&'a [u8]; 2],
    pub cms_der: &'a [u8],
    pub signed_revision_len: usize,
}

impl<'a> DetachedPdfSignature<'a> {
    /// Extract detached CMS from an indirect signature dictionary in the
    /// supplied PDF. The parsed document and raw bytes must be the same PDF.
    pub fn from_document(
        pdf: &'a [u8],
        doc: &'a Document,
        signature: ObjectId,
    ) -> Result<Self, YamPdfError> {
        if doc.is_encrypted() || doc.xref_recovery.is_some() {
            return Err(invalid(
                "Encrypted PDFs and reconstructed cross-reference tables are unsupported",
            ));
        }
        let Some(XrefEntry::Normal { offset, generation }) = doc.reference_table.get(signature.0)
        else {
            return Err(invalid(
                "Signature must have a direct cross-reference entry",
            ));
        };
        if *generation != signature.1 {
            return Err(invalid(
                "Signature generation differs from its cross-reference entry",
            ));
        }
        let dictionary = doc
            .get_object(signature)
            .and_then(|object| object.as_dict())
            .map_err(|_| invalid("Signature object must be a dictionary"))?;
        let subfilter = dictionary
            .get(b"SubFilter")
            .and_then(|object| object.as_name())
            .map_err(|_| invalid("Signature must declare its CMS subfilter"))?;
        if !matches!(subfilter, b"adbe.pkcs7.detached" | b"ETSI.CAdES.detached") {
            return Err(invalid("Signature CMS subfilter is unsupported"));
        }
        let values = dictionary
            .get(b"ByteRange")
            .and_then(|object| object.as_array())
            .map_err(|_| invalid("Signature must declare a four-integer ByteRange"))?;
        let [first, first_len, second, second_len] = values.as_slice() else {
            return Err(invalid("Signature must declare a four-integer ByteRange"));
        };
        let offset =
            usize::try_from(*offset).map_err(|_| invalid("Signature object offset is invalid"))?;
        let contents = dictionary
            .get(b"Contents")
            .and_then(|object| object.as_str())
            .map_err(|_| invalid("Signature must store direct hexadecimal Contents"))?;
        let token = locate_contents(pdf, offset, signature)?;
        let positions = [first, first_len, second, second_len].map(|value| value.as_i64());
        let [Ok(first), Ok(first_len), Ok(second), Ok(second_len)] = positions else {
            return Err(invalid("Signature must declare a four-integer ByteRange"));
        };
        let extracted =
            Self::from_token(pdf, [first, first_len, second, second_len], token, contents)?;
        let revision = &pdf[..extracted.signed_revision_len];
        let last = revision
            .iter()
            .rposition(|&byte| !pdf_space(byte))
            .ok_or_else(|| invalid("Signed revision is empty"))?;
        if !revision[..=last].ends_with(b"%%EOF") {
            return Err(invalid(
                "Signature ByteRange does not end at a PDF revision boundary",
            ));
        }
        Ok(extracted)
    }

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
        let signed_revision_len = second_offset
            .checked_add(second_len)
            .filter(|&end| end <= pdf.len())
            .ok_or_else(|| invalid("ByteRange exceeds the PDF length"))?;
        if first_offset != 0
            || first_len >= second_offset
            || contents_token != (first_len..second_offset)
        {
            return Err(invalid(
                "ByteRange must cover the revision except for its Contents token",
            ));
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
    usize::try_from(value)
        .ok()
        .filter(|&value| value != 0)
        .ok_or_else(|| {
            invalid("ByteRange positions and lengths must be positive after the first offset")
        })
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
    let body = token
        .strip_prefix(b"<")
        .and_then(|token| token.strip_suffix(b">"))
        .ok_or_else(|| invalid("PDF signature Contents must be one hexadecimal token"))?;
    let mut digits = body.iter().copied().filter(|&byte| !pdf_space(byte));
    for &byte in parsed {
        if digits.next().and_then(hex_digit) != Some(byte >> 4)
            || digits.next().and_then(hex_digit) != Some(byte & 0x0f)
        {
            return Err(invalid("PDF signature token differs from parsed Contents"));
        }
    }
    if digits.next().is_some() {
        return Err(invalid(
            "PDF signature Contents includes additional hexadecimal data",
        ));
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
        let bytes = tail
            .get(..count)
            .filter(|bytes| (1..=3).contains(&bytes.len()))
            .ok_or_else(|| invalid("Detached CMS has an unsupported DER length"))?;
        let body_length = bytes
            .iter()
            .fold(0usize, |length, &byte| (length << 8) | usize::from(byte));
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
        return Err(invalid(
            "Detached CMS has an empty sequence or nonzero padding",
        ));
    }
    Ok(der)
}

fn pdf_space(byte: u8) -> bool {
    matches!(byte, 0 | 9 | 10 | 12 | 13 | 32)
}

fn delimiter(byte: u8) -> bool {
    pdf_space(byte) || matches!(byte, b'(' | b')' | b'<' | b'>' | b'[' | b']' | b'/' | b'%')
}

fn next_token(source: &[u8], cursor: &mut usize) -> Option<Range<usize>> {
    loop {
        while source.get(*cursor).is_some_and(|&byte| pdf_space(byte)) {
            *cursor += 1;
        }
        if source.get(*cursor) != Some(&b'%') {
            break;
        }
        *cursor += source[*cursor..]
            .iter()
            .position(|byte| matches!(byte, b'\r' | b'\n'))?;
    }
    let start = *cursor;
    let first = *source.get(start)?;
    *cursor += 1;
    match first {
        b'(' => {
            let mut depth = 1u32;
            while depth != 0 {
                match *source.get(*cursor)? {
                    b'\\' => *cursor += 1,
                    b'(' => depth += 1,
                    b')' => depth -= 1,
                    _ => (),
                }
                *cursor += 1;
            }
        }
        b'<' | b'>' if source.get(*cursor) == Some(&first) => *cursor += 1,
        b'<' => *cursor += source[*cursor..].iter().position(|&byte| byte == b'>')? + 1,
        b'[' | b']' | b'>' | b')' => (),
        _ => {
            while source.get(*cursor).is_some_and(|&byte| !delimiter(byte)) {
                *cursor += 1;
            }
        }
    }
    Some(start..*cursor)
}

fn contents_key(token: &[u8]) -> bool {
    let Some(name) = token.strip_prefix(b"/") else {
        return false;
    };
    let mut bytes = name.iter().copied();
    for &expected in b"Contents" {
        let actual = match bytes.next() {
            Some(b'#') => bytes
                .next()
                .and_then(hex_digit)
                .zip(bytes.next().and_then(hex_digit))
                .map(|(high, low)| high << 4 | low),
            other => other,
        };
        if actual != Some(expected) {
            return false;
        }
    }
    bytes.next().is_none()
}

fn locate_contents(
    pdf: &[u8],
    offset: usize,
    signature: ObjectId,
) -> Result<Range<usize>, YamPdfError> {
    let end = offset
        .saturating_add(MAX_SIGNATURE_OBJECT_BYTES)
        .min(pdf.len());
    let logical_error = || invalid("Signature Contents token was not found in its indirect object");
    let source = pdf.get(offset..end).ok_or_else(logical_error)?;
    let mut cursor = 0;
    let number =
        next_token(source, &mut cursor).and_then(|token| std::str::from_utf8(&source[token]).ok());
    let generation =
        next_token(source, &mut cursor).and_then(|token| std::str::from_utf8(&source[token]).ok());
    if number.and_then(|number| number.parse::<u32>().ok()) != Some(signature.0)
        || generation.and_then(|number| number.parse::<u16>().ok()) != Some(signature.1)
        || next_token(source, &mut cursor).map(|token| &source[token]) != Some(b"obj")
        || next_token(source, &mut cursor).map(|token| &source[token]) != Some(b"<<")
    {
        return Err(logical_error());
    }
    let mut containers = vec![b">>".as_slice()];
    let mut contents = None;
    while let Some(range) = next_token(source, &mut cursor) {
        match &source[range] {
            b"<<" => containers.push(b">>"),
            b"[" => containers.push(b"]"),
            close @ (b">>" | b"]") => {
                if containers.pop() != Some(close) {
                    return Err(logical_error());
                }
                if containers.is_empty() {
                    if next_token(source, &mut cursor).map(|token| &source[token])
                        != Some(b"endobj")
                    {
                        return Err(logical_error());
                    }
                    return contents.ok_or_else(logical_error);
                }
            }
            key if containers.len() == 1 && contents_key(key) => {
                let value = next_token(source, &mut cursor).ok_or_else(logical_error)?;
                if contents.is_some()
                    || !source[value.clone()].starts_with(b"<")
                    || source[value.clone()].starts_with(b"<<")
                {
                    return Err(invalid(
                        "Signature must have exactly one top-level hexadecimal Contents value",
                    ));
                }
                contents = Some((offset + value.start)..(offset + value.end));
            }
            _ => (),
        }
        if containers.len() > 64 {
            return Err(logical_error());
        }
    }
    Err(logical_error())
}

#[cfg(test)]
mod tests {
    use super::locate_contents;

    #[test]
    fn finds_only_the_top_level_contents_token() {
        let pdf = b"prefix 23 0 obj\n<< /Reason (ignored (nested /Contents <22>)) /Reference [<< /Contents <33> >>]\n% /Contents <44>\n/Co#6Etents <ABCD> >>\nendobj\nsuffix";
        let offset = b"prefix ".len();
        let range = locate_contents(pdf, offset, (23, 0)).unwrap();
        assert_eq!(&pdf[range], b"<ABCD>");
    }

    #[test]
    fn rejects_duplicate_same_level_contents_even_with_escaped_names() {
        let object = b"23 0 obj\n<< /Contents <A1> /Co#6Etents <B1> >>\nendobj";
        let error = locate_contents(object, 0, (23, 0)).unwrap_err();
        assert!(error.message.contains("exactly one"));
    }

    #[test]
    fn rejects_an_object_offset_that_points_at_a_decoy() {
        let object =
            b"24 0 obj\n<< /Contents <AB> >> endobj\n23 0 obj\n<< /Contents <CD> >> endobj";
        assert!(locate_contents(object, 0, (23, 0)).is_err());
    }
}
