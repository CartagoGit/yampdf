//! Only the fourteen built-in Type 1 faces with no optional entries are interchangeable.
//! Page resource names stay local. Encodings, descriptors and embedded programs are never pooled.
use crate::contract::errors_constant::YamPdfError;
use lopdf::{Object, ObjectId};

const FACES: [&[u8]; 14] = [
    b"Courier", b"Courier-Bold", b"Courier-Oblique", b"Courier-BoldOblique",
    b"Helvetica", b"Helvetica-Bold", b"Helvetica-Oblique", b"Helvetica-BoldOblique",
    b"Times-Roman", b"Times-Bold", b"Times-Italic", b"Times-BoldItalic",
    b"Symbol", b"ZapfDingbats",
];

#[derive(Default)]
pub(super) struct StandardFontPool([Option<ObjectId>; FACES.len()]);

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

impl StandardFontPool {
    pub(super) fn allocate(
        &mut self,
        object: &Object,
        fresh: impl FnOnce() -> Result<ObjectId, YamPdfError>,
    ) -> Result<(ObjectId, bool), YamPdfError> {
        let Some(index) = face_index(object) else { return Ok((fresh()?, false)) };
        if let Some(id) = self.0[index] {
            return Ok((id, true));
        }
        let id = fresh()?;
        self.0[index] = Some(id);
        Ok((id, false))
    }
}
