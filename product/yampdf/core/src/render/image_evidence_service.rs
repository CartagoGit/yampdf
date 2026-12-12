//! Bounded PDF-side image evidence for a later render/source crosswalk.
//!
//! This deliberately recognizes only direct, unambiguous page image invocations.
//! Unsupported PDF features produce no candidate instead of a guessed match.

use std::collections::HashMap;

use lopdf::{content::Content, Document, Object, ObjectId, Stream};
use sha2::{Digest, Sha256};
use crate::contract::job_contract::ImageEvidenceLimits;

const MAX_PDF_BYTES: usize = 32 * 1024 * 1024;
const MAX_PDF_OBJECTS: usize = 100_000;
const MAX_PAGES: usize = 128;
const MAX_PAGE_CONTENT_BYTES: usize = 2 * 1024 * 1024;
const MAX_TOTAL_PAGE_CONTENT_BYTES: usize = 8 * 1024 * 1024;
const MAX_ICC_PROFILE_BYTES: usize = 64 * 1024;
// Exact Google/Chromium sRGB v4 profile emitted by the pinned engine
// 158.0.8127.107. Other ICC profiles remain unsupported and unmatched.
const PINNED_CHROMIUM_SRGB_PROFILE_SHA256: [u8; 32] = [
    0xd9, 0xf8, 0x22, 0xe8, 0x08, 0x3f, 0x2f, 0x4d, 0x1c, 0x91, 0xe8, 0x87, 0x45, 0x4b, 0xe5,
    0xf7, 0x5e, 0x8c, 0x71, 0x44, 0xb2, 0x85, 0x34, 0x08, 0xf3, 0x61, 0xe3, 0xc4, 0xa7, 0xa6,
    0xb3, 0x6d,
];

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct PdfImageCandidate {
    pub page_index: u32,
    pub width: u32,
    pub height: u32,
    pub pixel_sha256: [u8; 32],
}

/// Return pixel identities only for unique, directly invoked, opaque DeviceRGB
/// images. Any unsupported direct Do image/form makes the document unknown.
pub(crate) fn unique_direct_rgb_images(pdf: &[u8], limits: &ImageEvidenceLimits) -> Vec<PdfImageCandidate> {
    if pdf.is_empty() || pdf.len() > MAX_PDF_BYTES {
        return Vec::new();
    }
    let Ok(document) = Document::load_mem(pdf) else { return Vec::new() };
    if document.objects.len() > MAX_PDF_OBJECTS {
        return Vec::new();
    }
    let pages = document.get_pages();
    if pages.is_empty() || pages.len() > MAX_PAGES {
        return Vec::new();
    }

    let mut total_content_bytes = 0usize;
    let mut invocations: HashMap<ObjectId, (u32, usize)> = HashMap::new();
    for (page_number, page_id) in pages {
        let content_limit = MAX_PAGE_CONTENT_BYTES.min(
            MAX_TOTAL_PAGE_CONTENT_BYTES.saturating_sub(total_content_bytes),
        );
        if content_limit == 0 {
            return Vec::new();
        }
        let Ok(content_bytes) = document.get_page_content_with_limit(page_id, content_limit) else {
            return Vec::new();
        };
        total_content_bytes = match total_content_bytes.checked_add(content_bytes.len()) {
            Some(total) if total <= MAX_TOTAL_PAGE_CONTENT_BYTES => total,
            _ => return Vec::new(),
        };
        let Ok(content) = Content::decode(&content_bytes) else { return Vec::new() };
        let Ok((inline_resources, resource_ids)) = document.get_page_resources(page_id) else {
            return Vec::new();
        };
        let resources = inline_resources.or_else(|| {
            resource_ids.first().and_then(|id| document.get_dictionary(*id).ok())
        });

        for operation in content.operations {
            if operation.operator == "BI" {
                return Vec::new();
            }
            if operation.operator != "Do" {
                continue;
            }
            let [Object::Name(name)] = operation.operands.as_slice() else { return Vec::new() };
            let Some(resources) = resources else { return Vec::new() };
            let Ok(xobjects) = resources.get(b"XObject") else { return Vec::new() };
            let Ok((_, Object::Dictionary(xobjects))) = document.dereference(xobjects) else {
                return Vec::new();
            };
            let Ok(object) = xobjects.get(name) else { return Vec::new() };
            let Ok((Some(object_id), object)) = document.dereference(object) else { return Vec::new() };
            let Ok(stream) = object.as_stream() else { return Vec::new() };
            if image_subtype(stream).is_none() {
                // Form XObjects can contain further image invocations; this
                // foundation does not recurse into them.
                return Vec::new();
            }
            let entry = invocations.entry(object_id).or_insert((page_number.saturating_sub(1), 0));
            entry.1 = match entry.1.checked_add(1) {
                Some(count) => count,
                None => return Vec::new(),
            };
        }
    }
    if invocations.is_empty() {
        return Vec::new();
    }

    let mut total_decoded = 0usize;
    let mut candidates = Vec::with_capacity(invocations.len());
    for (object_id, (page_index, invocation_count)) in invocations {
        let Ok(stream) = document.get_object(object_id).and_then(Object::as_stream) else {
            return Vec::new();
        };
        let Some((width, height, expected_len)) = supported_rgb_image(&document, stream, limits) else {
            return Vec::new();
        };
        total_decoded = match total_decoded.checked_add(expected_len) {
            Some(total) if total <= limits.pdf_decoded_pixel_bytes => total,
            _ => return Vec::new(),
        };
        let Ok(pixels) = stream.decompressed_content_with_limit(expected_len) else {
            return Vec::new();
        };
        if pixels.len() != expected_len {
            return Vec::new();
        }
        candidates.push((PdfImageCandidate {
            page_index,
            width,
            height,
            pixel_sha256: Sha256::digest(&pixels).into(),
        }, invocation_count));
    }

    // Drop every repeated placement and every pixel identity represented by
    // more than one PDF image object. A later source crosswalk can only use a
    // candidate when both sides are unique.
    let mut identity_counts: HashMap<[u8; 32], usize> = HashMap::new();
    for (candidate, _) in &candidates {
        *identity_counts.entry(candidate.pixel_sha256).or_default() += 1;
    }
    candidates
        .into_iter()
        .filter_map(|(candidate, count)| {
            (count == 1 && identity_counts.get(&candidate.pixel_sha256) == Some(&1)).then_some(candidate)
        })
        .collect()
}

fn image_subtype(stream: &Stream) -> Option<()> {
    (stream.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Image").then_some(())
}

fn supported_rgb_image(document: &Document, stream: &Stream, limits: &ImageEvidenceLimits) -> Option<(u32, u32, usize)> {
    let dict = &stream.dict;
    if dict.has(b"Mask") || dict.has(b"SMask") || dict.has(b"Decode") {
        return None;
    }
    match dict.get(b"ImageMask") {
        Err(_) | Ok(Object::Boolean(false)) => {}
        _ => return None,
    }
    if !supported_rgb_color_space(document, dict.get(b"ColorSpace").ok()?) {
        return None;
    }
    if dict.get(b"BitsPerComponent").ok()?.as_i64().ok()? != 8 {
        return None;
    }
    match dict.get(b"Filter") {
        Err(_) => {}
        Ok(Object::Name(filter)) if filter == b"FlateDecode" || filter == b"Fl" => {}
        _ => return None,
    }
    let width = u32::try_from(dict.get(b"Width").ok()?.as_i64().ok()?).ok()?;
    let height = u32::try_from(dict.get(b"Height").ok()?.as_i64().ok()?).ok()?;
    if width == 0 || height == 0 || width > limits.max_dimension || height > limits.max_dimension {
        return None;
    }
    let len = (width as usize).checked_mul(height as usize)?.checked_mul(3)?;
    (len <= limits.pdf_decoded_pixel_bytes).then_some((width, height, len))
}

fn supported_rgb_color_space(document: &Document, color_space: &Object) -> bool {
    if color_space.as_name().ok() == Some(b"DeviceRGB" as &[u8]) {
        return true;
    }
    let Object::Array(items) = color_space else { return false };
    let [Object::Name(kind), profile_ref] = items.as_slice() else { return false };
    if kind != b"ICCBased" {
        return false;
    }
    let Ok((Some(_), profile_object)) = document.dereference(profile_ref) else { return false };
    let Ok(profile) = profile_object.as_stream() else { return false };
    if profile.dict.get(b"N").and_then(Object::as_i64).ok() != Some(3)
        || profile.dict.has(b"Alternate")
        || profile.dict.has(b"Range")
    {
        return false;
    }
    let Ok(profile_bytes) = profile.decompressed_content_with_limit(MAX_ICC_PROFILE_BYTES) else {
        return false;
    };
    let identity: [u8; 32] = Sha256::digest(profile_bytes).into();
    identity == PINNED_CHROMIUM_SRGB_PROFILE_SHA256
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::job_contract::image_evidence_limits;
    use lopdf::{content::Operation, dictionary, Dictionary};

    fn image_document(images: &[(&[u8], &str)], invocations: &[&str]) -> Vec<u8> {
        let mut document = Document::with_version("1.7");
        let pages_id = document.new_object_id();
        let page_id = document.new_object_id();
        let catalog_id = document.new_object_id();
        let mut xobjects = Dictionary::new();
        for (pixels, name) in images {
            let image_id = document.new_object_id();
            let image = Stream::new(dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => 1,
                "Height" => 1,
                "ColorSpace" => "DeviceRGB",
                "BitsPerComponent" => 8,
            }, pixels.to_vec());
            document.objects.insert(image_id, Object::Stream(image));
            xobjects.set(*name, Object::Reference(image_id));
        }
        let operations: Vec<Operation> = invocations.iter()
            .map(|name| Operation::new("Do", vec![Object::Name(name.as_bytes().to_vec())]))
            .collect();
        let content_id = document.add_object(Object::Stream(Stream::new(
            Dictionary::new(), Content { operations }.encode().unwrap(),
        )));
        let resources = Dictionary::from_iter([("XObject", Object::Dictionary(xobjects))]);
        document.objects.insert(page_id, Object::Dictionary(dictionary! {
            "Type" => "Page",
            "Parent" => Object::Reference(pages_id),
            "MediaBox" => vec![0.into(), 0.into(), 100.into(), 100.into()],
            "Resources" => Object::Dictionary(resources),
            "Contents" => Object::Reference(content_id),
        }));
        document.objects.insert(pages_id, Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => vec![Object::Reference(page_id)],
            "Count" => 1,
        }));
        document.objects.insert(catalog_id, Object::Dictionary(dictionary! {
            "Type" => "Catalog",
            "Pages" => Object::Reference(pages_id),
        }));
        document.trailer.set("Root", Object::Reference(catalog_id));
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    #[test]
    fn identifies_distinct_direct_opaque_rgb_images() {
        let pdf = image_document(&[(&[255, 0, 0], "Red"), (&[0, 0, 255], "Blue")], &["Red", "Blue"]);
        let images = unique_direct_rgb_images(&pdf, image_evidence_limits());
        assert_eq!(images.len(), 2);
        assert_eq!(images[0].page_index, 0);
        assert_eq!((images[0].width, images[0].height), (1, 1));
        assert_ne!(images[0].pixel_sha256, images[1].pixel_sha256);
    }

    #[test]
    fn rejects_pixel_identity_and_invocation_ambiguity() {
        let same_pixels = [11, 22, 33];
        let duplicate_objects = image_document(
            &[(&same_pixels, "First"), (&same_pixels, "Second")],
            &["First", "Second"],
        );
        assert!(unique_direct_rgb_images(&duplicate_objects, image_evidence_limits()).is_empty());

        let repeated_invocation = image_document(&[(&same_pixels, "Only")], &["Only", "Only"]);
        assert!(unique_direct_rgb_images(&repeated_invocation, image_evidence_limits()).is_empty());
    }

    #[test]
    fn image_evidence_bounds_match_the_neutral_job_schema() {
        let schema: serde_json::Value = serde_json::from_str(include_str!("../../contract/job.schema.json")).unwrap();
        let limits = &schema["x-yampdf-image-evidence-limits"];
        let parsed = image_evidence_limits();
        assert_eq!(limits["maxDimension"].as_u64(), Some(parsed.max_dimension as u64));
        assert_eq!(limits["maxPlacements"].as_u64(), Some(parsed.max_placements as u64));
        assert_eq!(limits["inlineSourceBytes"].as_u64(), Some(parsed.inline_source_bytes as u64));
        assert_eq!(limits["browserDecodedPixelBytes"].as_u64(), Some(parsed.browser_decoded_pixel_bytes as u64));
        assert_eq!(limits["pdfDecodedPixelBytes"].as_u64(), Some(parsed.pdf_decoded_pixel_bytes as u64));
        assert_eq!(limits["metadataBytes"].as_u64(), Some(parsed.metadata_bytes as u64));
        assert_eq!(limits["maxMimeBytes"].as_u64(), Some(parsed.max_mime_bytes as u64));
    }
}
