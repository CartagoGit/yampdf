use std::collections::{BTreeMap, HashMap, HashSet};

use jpeg_encoder::{ColorType, Encoder, SamplingFactor};
use lopdf::{Dictionary, Document, Object, ObjectId, StringFormat};
use sha2::{Digest, Sha256};

const JPEG_QUALITY: u8 = 98;
const MAX_IDENTITY_DEPTH: usize = 32;
const MAX_REENCODE_IMAGE_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ImageReencodingResult {
    pub images_before: usize,
    pub images_encoded: usize,
    pub bytes_before: usize,
    pub bytes_after: usize,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ImageDeduplicationResult {
    pub images_before: usize,
    pub images_after: usize,
    pub deduplicated_images: usize,
    pub pruned_objects: usize,
}

pub fn deduplicate_image_xobjects(doc: &mut Document) -> ImageDeduplicationResult {
    let images: Vec<(ObjectId, [u8; 32])> = doc
        .objects
        .iter()
        .filter_map(|(id, object)| {
            if !is_image_xobject(object) {
                return None;
            }
            image_identity(doc, *id).map(|identity| (*id, identity))
        })
        .collect();
    let images_before = images.len();
    let mut canonical: HashMap<[u8; 32], ObjectId> = HashMap::new();
    let mut replacements = BTreeMap::new();

    for (id, identity) in images {
        match canonical.get(&identity) {
            Some(existing) => {
                replacements.insert(id, *existing);
            }
            None => {
                canonical.insert(identity, id);
            }
        }
    }

    if replacements.is_empty() {
        return ImageDeduplicationResult {
            images_before,
            images_after: images_before,
            ..ImageDeduplicationResult::default()
        };
    }

    for object in doc.objects.values_mut() {
        remap_references(object, &replacements);
    }
    for (_, value) in doc.trailer.iter_mut() {
        remap_references(value, &replacements);
    }
    let pruned = doc.prune_objects();

    ImageDeduplicationResult {
        images_before,
        images_after: count_image_xobjects(doc),
        deduplicated_images: replacements.len(),
        pruned_objects: pruned.len(),
    }
}

pub fn reencode_rgb_image_xobjects(doc: &mut Document) -> ImageReencodingResult {
    let images: Vec<ObjectId> = doc
        .objects
        .iter()
        .filter_map(|(id, object)| is_reencodable_rgb_image(doc, object).then_some(*id))
        .collect();
    let images_before = images.len();
    let mut bytes_before = 0;
    let mut bytes_after = 0;
    let mut images_encoded = 0;

    for id in images {
        let Some(Object::Stream(stream)) = doc.objects.get_mut(&id) else { continue };
        let original_length = stream.content.len();
        let Ok(width) = stream.dict.get(b"Width").and_then(Object::as_i64) else { continue };
        let Ok(height) = stream.dict.get(b"Height").and_then(Object::as_i64) else { continue };
        let Ok(width) = u16::try_from(width) else { continue };
        let Ok(height) = u16::try_from(height) else { continue };
        let Some(expected_length) = usize::from(width)
            .checked_mul(usize::from(height))
            .and_then(|area| area.checked_mul(3))
        else {
            continue;
        };
        if expected_length == 0 || expected_length > MAX_REENCODE_IMAGE_BYTES {
            continue;
        }
        let Ok(pixels) = stream.decompressed_content_with_limit(expected_length) else { continue };
        if pixels.len() != expected_length {
            continue;
        }

        let mut encoded = Vec::new();
        let mut encoder = Encoder::new(&mut encoded, JPEG_QUALITY);
        encoder.set_sampling_factor(SamplingFactor::F_1_1);
        if encoder.encode(&pixels, width, height, ColorType::Rgb).is_err() || encoded.len() >= original_length {
            continue;
        }

        bytes_before += original_length;
        bytes_after += encoded.len();
        images_encoded += 1;
        stream.dict.set("Filter", Object::Name(b"DCTDecode".to_vec()));
        stream.dict.remove(b"DecodeParms");
        stream.dict.set("Length", Object::Integer(encoded.len() as i64));
        stream.content = encoded;
    }

    ImageReencodingResult {
        images_before,
        images_encoded,
        bytes_before,
        bytes_after,
    }
}

fn is_reencodable_rgb_image(doc: &Document, object: &Object) -> bool {
    let Ok(stream) = object.as_stream() else { return false };
    if !is_image_xobject(object)
        || stream.dict.get(b"Mask").is_ok()
        || stream.dict.get(b"SMask").is_ok()
        || stream.dict.get(b"Decode").is_ok()
        || stream.dict.get(b"DecodeParms").is_ok()
        || stream.dict.get(b"F").is_ok()
        || stream.dict.get(b"FFilter").is_ok()
        || stream.dict.get(b"ImageMask").and_then(Object::as_bool).unwrap_or(false)
        || stream.dict.get(b"BitsPerComponent").and_then(Object::as_i64).ok() != Some(8)
    {
        return false;
    }
    let filter = stream
        .dict
        .get(b"Filter")
        .ok()
        .and_then(|value| value.as_name().ok());
    if filter != Some(b"FlateDecode" as &[u8]) && filter != Some(b"Fl" as &[u8]) {
        return false;
    }
    stream.dict.get(b"ColorSpace").ok().is_some_and(|color_space| {
        is_rgb_color_space(doc, color_space, 0)
    })
}

fn is_rgb_color_space(doc: &Document, object: &Object, depth: usize) -> bool {
    if depth > 4 {
        return false;
    }
    match object {
        Object::Name(name) => name == b"DeviceRGB",
        Object::Reference(id) => doc
            .get_object(*id)
            .ok()
            .is_some_and(|resolved| is_rgb_color_space(doc, resolved, depth + 1)),
        Object::Array(values) => {
            if values.first().and_then(|value| value.as_name().ok()) == Some(b"ICCBased" as &[u8]) {
                return values.get(1).is_some_and(|profile| {
                    let profile = match profile {
                        Object::Reference(id) => doc.get_object(*id).ok(),
                        value => Some(value),
                    };
                    profile.and_then(|value| value.as_stream().ok()).is_some_and(|stream| {
                        stream.dict.get(b"N").and_then(Object::as_i64).ok() == Some(3)
                    })
                });
            }
            false
        }
        _ => false,
    }
}

fn count_image_xobjects(doc: &Document) -> usize {
    doc.objects
        .values()
        .filter(|object| is_image_xobject(object))
        .count()
}

pub(crate) fn is_image_xobject(object: &Object) -> bool {
    object
        .as_stream()
        .ok()
        .and_then(|stream| stream.dict.get(b"Subtype").ok())
        .and_then(|subtype| subtype.as_name().ok())
        == Some(b"Image" as &[u8])
}

pub(crate) fn image_identity(doc: &Document, id: ObjectId) -> Option<[u8; 32]> {
    let object = doc.objects.get(&id)?;
    let mut hasher = Sha256::new();
    let mut visiting = HashSet::new();
    hash_object(doc, object, 0, &mut visiting, &mut hasher)?;
    Some(hasher.finalize().into())
}

fn hash_object(
    doc: &Document,
    object: &Object,
    depth: usize,
    visiting: &mut HashSet<ObjectId>,
    hasher: &mut Sha256,
) -> Option<()> {
    if depth > MAX_IDENTITY_DEPTH {
        return None;
    }
    match object {
        Object::Null => hasher.update(b"0"),
        Object::Boolean(value) => {
            hasher.update(b"B");
            hasher.update([u8::from(*value)]);
        }
        Object::Integer(value) => {
            hasher.update(b"I");
            hasher.update(value.to_be_bytes());
        }
        Object::Real(value) => {
            hasher.update(b"R");
            hasher.update(value.to_bits().to_be_bytes());
        }
        Object::Name(value) => {
            hash_bytes(hasher, b"N", value);
        }
        Object::String(value, format) => {
            hash_bytes(
                hasher,
                match format {
                    StringFormat::Literal => b"SL",
                    StringFormat::Hexadecimal => b"SH",
                },
                value,
            );
        }
        Object::Array(values) => {
            hasher.update(b"A");
            hasher.update((values.len() as u64).to_be_bytes());
            for value in values {
                hash_object(doc, value, depth + 1, visiting, hasher)?;
            }
        }
        Object::Dictionary(dictionary) => {
            hasher.update(b"D");
            hash_dictionary(doc, dictionary, depth + 1, visiting, hasher)?;
        }
        Object::Stream(stream) => {
            hasher.update(b"S");
            hash_dictionary(doc, &stream.dict, depth + 1, visiting, hasher)?;
            hash_bytes(hasher, b"C", &stream.content);
        }
        Object::Reference(id) => {
            hasher.update(b"@");
            if !visiting.insert(*id) {
                return None;
            }
            let referenced = doc.objects.get(id)?;
            let result = hash_object(doc, referenced, depth + 1, visiting, hasher);
            visiting.remove(id);
            result?;
        }
    }
    Some(())
}

fn hash_dictionary(
    doc: &Document,
    dictionary: &Dictionary,
    depth: usize,
    visiting: &mut HashSet<ObjectId>,
    hasher: &mut Sha256,
) -> Option<()> {
    let mut entries: Vec<_> = dictionary.iter().collect();
    entries.sort_by(|(left, _), (right, _)| left.cmp(right));
    hasher.update((entries.len() as u64).to_be_bytes());
    for (key, value) in entries {
        hash_bytes(hasher, b"K", key);
        hash_object(doc, value, depth + 1, visiting, hasher)?;
    }
    Some(())
}

fn hash_bytes(hasher: &mut Sha256, tag: &[u8], value: &[u8]) {
    hasher.update(tag);
    hasher.update((value.len() as u64).to_be_bytes());
    hasher.update(value);
}

fn remap_references(object: &mut Object, replacements: &BTreeMap<ObjectId, ObjectId>) {
    match object {
        Object::Reference(id) => {
            if let Some(canonical) = replacements.get(id) {
                *id = *canonical;
            }
        }
        Object::Array(values) => {
            for value in values {
                remap_references(value, replacements);
            }
        }
        Object::Dictionary(dictionary) => {
            for (_, value) in dictionary.iter_mut() {
                remap_references(value, replacements);
            }
        }
        Object::Stream(stream) => {
            for (_, value) in stream.dict.iter_mut() {
                remap_references(value, replacements);
            }
        }
        _ => {}
    }
}
