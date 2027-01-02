//! Only the fourteen built-in Type 1 faces with no optional entries are interchangeable.
//! For embedded fonts, only identical Flate font programs can be shared.
//! Resource names, widths, descriptors and character maps remain local.
use crate::contract::errors_constant::YamPdfError;
use lopdf::{Document, Object, ObjectId};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};

const MAX_PROGRAMS: usize = 4096;
const MAX_PROGRAM_BYTES: usize = 8 * 1024 * 1024;
type ProgramKey = (i64, [u8; 32]);

const FACES: [&[u8]; 14] = [
    b"Courier", b"Courier-Bold", b"Courier-Oblique", b"Courier-BoldOblique",
    b"Helvetica", b"Helvetica-Bold", b"Helvetica-Oblique", b"Helvetica-BoldOblique",
    b"Times-Roman", b"Times-Bold", b"Times-Italic", b"Times-BoldItalic",
    b"Symbol", b"ZapfDingbats",
];

#[derive(Default)]
pub(super) struct MergeFontPool {
    faces: [Option<ObjectId>; FACES.len()],
    programs: BTreeMap<ProgramKey, ObjectId>,
}

pub(super) struct SourceFonts<'a> {
    pool: &'a mut MergeFontPool,
    programs: BTreeSet<ObjectId>,
}

impl MergeFontPool {
    pub(super) fn for_source(&mut self, src: &Document) -> SourceFonts<'_> {
        let programs = src.objects.values().filter_map(|obj| {
            let dict = obj.as_dict().ok()?;
            if !dict.has_type(b"FontDescriptor") {
                return None;
            }
            dict.get(b"FontFile2").ok()?.as_reference().ok()
        }).take(MAX_PROGRAMS).collect();
        SourceFonts { pool: self, programs }
    }
}

fn program_key(object: &Object) -> Option<ProgramKey> {
    let stream = object.as_stream().ok()?;
    let dict = &stream.dict;
    let length = dict.get(b"Length1").ok()?.as_i64().ok()?;
    // No indirect parameters, alternate data sources or additional stream semantics.
    if dict.len() != 3 || length <= 0 || stream.content.is_empty()
        || stream.content.len() > MAX_PROGRAM_BYTES
        || dict.get(b"Filter").ok()?.as_name().ok()? != b"FlateDecode"
        || dict.get(b"Length").ok()?.as_i64().ok()? != stream.content.len() as i64
    {
        return None;
    }
    Some((length, Sha256::digest(&stream.content).into()))
}

fn face_index(object: &Object) -> Option<usize> {
    let Object::Dictionary(font) = object else { return None };
    if font.len() != 3 || font.get(b"Type").ok()?.as_name().ok()? != b"Font"
        || font.get(b"Subtype").ok()?.as_name().ok()? != b"Type1"
    {
        return None;
    }
    let name = font.get(b"BaseFont").ok()?.as_name().ok()?;
    FACES.iter().position(|&face| face == name)
}

impl SourceFonts<'_> {
    pub(super) fn allocate(
        &mut self,
        source_id: ObjectId,
        object: &Object,
        fresh: impl FnOnce() -> Result<ObjectId, YamPdfError>,
    ) -> Result<(ObjectId, bool), YamPdfError> {
        if let Some(index) = face_index(object) {
            let slot = &mut self.pool.faces[index];
            if let Some(id) = *slot {
                return Ok((id, true));
            }
            let id = fresh()?;
            *slot = Some(id);
            return Ok((id, false));
        }
        if self.programs.contains(&source_id) {
            if let Some(key) = program_key(object) {
                let programs = &mut self.pool.programs;
                if let Some(&id) = programs.get(&key) {
                    return Ok((id, true));
                }
                if programs.len() < MAX_PROGRAMS {
                    let id = fresh()?;
                    programs.insert(key, id);
                    return Ok((id, false));
                }
            }
        }
        Ok((fresh()?, false))
    }
}

/// Once font IDs are canonical, identical page-local font maps can share
/// one indirect dictionary. Other resource types stay on their own pages.
pub(super) fn share_uniform_font_resources(doc: &mut Document, pages: &[ObjectId]) {
    // Amortize the new object header and cross-reference entry even for
    // short resource names. No second index or per-page allocations.
    if pages.len() < 8 {
        return;
    }
    let resources = |id| doc.objects.get(&id)?.as_dict().ok()?.get(b"Resources").ok();
    let Some(first @ Object::Dictionary(map)) = resources(pages[0]) else { return };
    let Ok(fonts) = map.get(b"Font").and_then(Object::as_dict) else { return };
    if map.len() != 1 || fonts.is_empty() || fonts.len() > 32
        || !fonts.iter().all(|(_, font)| matches!(font, Object::Reference(_)))
        || !pages[1..].iter().all(|&id| resources(id) == Some(first))
    {
        return;
    }
    // Move the first map into the shared object and overwrite the existing
    // values in place, without cloning names or allocating a key per page.
    let shared = doc.new_object_id();
    for (index, &id) in pages.iter().enumerate() {
        let Ok(slot) = doc.get_dictionary_mut(id).and_then(|page| page.get_mut(b"Resources")) else {
            // All slots were verified above and the page tree is unchanged.
            continue;
        };
        let original = std::mem::replace(slot, Object::Reference(shared));
        if index == 0 {
            doc.objects.insert(shared, original);
        }
    }
}
