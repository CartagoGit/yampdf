//! Compose importer — one source document, one map, every object copied ONCE.
//!
//! Compose imposes a source page as a Form XObject. The page's resources
//! (fonts, images, nested XObjects) must exist in the OUTPUT document, and
//! the references inside them must point at the output's objects, not at the
//! source's.
//!
//! Copying the whole source document once per page is wrong twice over: the
//! output grows with pages × objects, and the references the page's
//! resources carry keep pointing at the SOURCE ids — which the output does
//! not have. The second fault only shows when the source's ids do not
//! coincide with the output's, which is the normal case for a real PDF.
//!
//! The importer holds ONE map per source document: an object is copied the
//! first time something asks for it and reused afterwards, so a font shared
//! by ten pages is copied once and the output grows with the objects the
//! pages actually use, not with the number of pages.

use lopdf::{Dictionary, Document, Object, ObjectId};
use std::collections::BTreeMap;

use crate::contract::errors_constant::{YamPdfError, PDF_INVALID};

/// The source-to-output object map of ONE source document.
pub struct ComposeImporter<'a> {
    src: &'a Document,
    /// source id -> output id. An object present here is already copied.
    map: BTreeMap<ObjectId, ObjectId>,
    /// The INLINE resources of a source object -> output id.
    ///
    /// A page tree may declare its /Resources inline, in the dictionary
    /// itself. Every page that inherits them needs the same dictionary, so
    /// it is copied once, under the id of the object that declares it.
    inline: BTreeMap<ObjectId, ObjectId>,
}

impl<'a> ComposeImporter<'a> {
    pub fn new(src: &'a Document) -> Self {
        Self { src, map: BTreeMap::new(), inline: BTreeMap::new() }
    }

    /// How many source objects have been copied into the output.
    pub fn imported(&self) -> usize {
        self.map.len() + self.inline.len()
    }

    /// Copy a source object into the output, ONCE.
    ///
    /// The same source object always yields the same output id: the pages of
    /// a source share the objects they share. A source object that does not
    /// exist is a broken document, not an empty one: the imposition fails
    /// with a stable diagnostic instead of writing a dangling reference.
    pub fn import(&mut self, out: &mut Document, id: ObjectId, op: &str) -> Result<ObjectId, YamPdfError> {
        if let Some(n) = self.map.get(&id) {
            return Ok(*n);
        }
        let obj = self.src.get_object(id).map_err(|e| {
            YamPdfError::new(
                PDF_INVALID,
                op,
                format!("compose: referenced object {id:?} does not exist: {e}"),
            )
        })?;
        // Reserve the id BEFORE the children are imported: a cycle in the
        // source must not loop forever.
        let nid = out.new_object_id();
        self.map.insert(id, nid);
        let mut copy = obj.clone();
        self.rewrite(out, &mut copy, op)?;
        out.objects.insert(nid, copy);
        Ok(nid)
    }

    /// Import the /Resources a page uses and return them as a VALUE the
    /// output can hold.
    ///
    /// `owner` is the id of the object that DECLARES the resources: the
    /// page itself, or the page tree node every page below inherits from.
    /// An inline dictionary is copied once, under that owner, so the pages
    /// that share it share the copy.
    pub fn import_resources(
        &mut self,
        out: &mut Document,
        owner: ObjectId,
        value: &Object,
        op: &str,
    ) -> Result<Object, YamPdfError> {
        match value {
            Object::Reference(id) => {
                let n = self.import(out, *id, op)?;
                Ok(Object::Reference(n))
            }
            other => {
                if let Some(n) = self.inline.get(&owner) {
                    return Ok(Object::Reference(*n));
                }
                let nid = out.new_object_id();
                self.inline.insert(owner, nid);
                let mut copy = other.clone();
                self.rewrite(out, &mut copy, op)?;
                out.objects.insert(nid, copy);
                Ok(Object::Reference(nid))
            }
        }
    }

    /// Rewrite every reference of a copied object so it points at the
    /// output's copy of what it referenced.
    fn rewrite(
        &mut self,
        out: &mut Document,
        obj: &mut Object,
        op: &str,
    ) -> Result<(), YamPdfError> {
        match obj {
            Object::Reference(id) => {
                let n = self.import(out, *id, op)?;
                *id = n;
            }
            Object::Array(items) => {
                for item in items.iter_mut() {
                    self.rewrite(out, item, op)?;
                }
            }
            Object::Dictionary(dict) => {
                for (_, value) in dict.iter_mut() {
                    self.rewrite(out, value, op)?;
                }
            }
            Object::Stream(stream) => {
                for (_, value) in stream.dict.iter_mut() {
                    self.rewrite(out, value, op)?;
                }
            }
            _ => {}
        }
        Ok(())
    }
}

/// Every reference of the document must resolve.
///
/// A composed document with a dangling reference is a document that opens in
/// some readers and fails in others, with no diagnostic anywhere: exactly
/// the failure the stable codes exist to prevent. The check is the last
/// thing compose does, so a broken composition is refused instead of
/// written.
pub fn assert_resolvable(doc: &Document, op: &str) -> Result<(), YamPdfError> {
    for (id, obj) in doc.objects.iter() {
        let mut dangling = Vec::new();
        collect_references(obj, &mut dangling);
        for r in dangling {
            if !doc.objects.contains_key(&r) {
                return Err(YamPdfError::new(
                    PDF_INVALID,
                    op,
                    format!("compose: object {id:?} references {r:?}, which does not exist in the output"),
                ));
            }
        }
    }
    Ok(())
}

fn collect_references(obj: &Object, out: &mut Vec<ObjectId>) {
    match obj {
        Object::Reference(id) => out.push(*id),
        Object::Array(items) => {
            for item in items.iter() {
                collect_references(item, out);
            }
        }
        Object::Dictionary(dict) => {
            for (_, value) in dict.iter() {
                collect_references(value, out);
            }
        }
        Object::Stream(stream) => {
            for (_, value) in stream.dict.iter() {
                collect_references(value, out);
            }
        }
        _ => {}
    }
}

/// An empty /Resources dictionary, for a page that declares none.
pub fn empty_resources() -> Object {
    Object::Dictionary(Dictionary::new())
}
