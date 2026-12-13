//! Prepare local link destinations once, then bind them to each output copy.

use super::estimated_object_bytes;
use crate::contract::errors_constant::{INVALID_INPUT, PDF_INVALID, UNSUPPORTED_CAPABILITY, YamPdfError};
use lopdf::{Dictionary, Document, Object, ObjectId};
use std::collections::{BTreeMap, BTreeSet};

const MAX_NAME_TREE_DEPTH: usize = 32;
const MAX_NAME_TREE_NODES: usize = 16_384;
const MAX_NAME_TREE_ENTRIES: usize = 65_536;
const MAX_NAME_TREE_KEY_BYTES: usize = 4 * 1024 * 1024;
const MAX_DESTINATION_NAME_BYTES: usize = 4 * 1024;

#[derive(Default)]
struct NameTreeIndex<'a> {
    nodes: BTreeSet<*const Dictionary>,
    names: BTreeMap<&'a [u8], &'a Object>,
    key_bytes: usize,
}

struct Destination {
    slot: usize,
    action: bool,
    values: Vec<Object>,
}

pub(super) struct LinkTemplate {
    pub dictionary: Dictionary,
    destination: Option<Destination>,
}

impl LinkTemplate {
    pub fn destination_bytes(&self) -> usize {
        self.destination.as_ref().map_or(0, |destination| {
            destination.values.iter().map(estimated_object_bytes).fold(0, usize::saturating_add)
        })
    }

    pub fn copy_for_page(&self, owner: ObjectId, target: impl FnOnce(usize) -> ObjectId) -> Object {
        let mut annotation = self.dictionary.clone();
        annotation.set("P", Object::Reference(owner));
        if let Some(destination) = &self.destination {
            let mut values = destination.values.clone();
            values[0] = Object::Reference(target(destination.slot));
            if destination.action {
                annotation.get_mut(b"A").and_then(Object::as_dict_mut)
                    .expect("prepared GoTo action").set("D", Object::Array(values));
            } else {
                annotation.set("Dest", Object::Array(values));
            }
        }
        Object::Dictionary(annotation)
    }
}

pub(super) fn resolve<'a>(document: &'a Document, value: &'a Object, op: &str) -> Result<&'a Object, YamPdfError> {
    document.dereference(value).map(|(_, object)| object)
        .map_err(|error| invalid(op, format!("invalid annotation or destination reference: {error}")))
}

pub(super) struct LinkDestinations<'a> {
    document: &'a Document,
    slots: &'a BTreeMap<ObjectId, usize>,
    tree: Option<BTreeMap<&'a [u8], &'a Object>>,
    op: &'a str,
    checkpoint: &'a dyn Fn() -> Result<(), YamPdfError>,
}

impl<'a> LinkDestinations<'a> {
    pub fn new(
        document: &'a Document, slots: &'a BTreeMap<ObjectId, usize>, op: &'a str,
        checkpoint: &'a dyn Fn() -> Result<(), YamPdfError>,
    ) -> Self {
        Self { document, slots, tree: None, op, checkpoint }
    }

    pub fn prepare(&mut self, annotation: &'a Dictionary, file_backed: bool) -> Result<LinkTemplate, YamPdfError> {
        let mut dictionary = annotation.clone();
        dictionary.remove(b"P");
        dictionary.remove(b"StructParent");
        let direct = annotation.get(b"Dest").ok();
        let action = annotation.get(b"A").ok();
        let destination = match (direct, action) {
            (Some(_), Some(_)) => return Err(unsupported(self.op, "link cannot have both a destination and an action")),
            (Some(value), None) => Some(self.prepare_destination(value, false)?),
            (None, Some(value)) => {
                let action = resolve(self.document, value, self.op)?.as_dict()
                    .map_err(|_| invalid(self.op, "invalid link action"))?;
                let kind = action.get(b"S").and_then(Object::as_name).ok();
                if let Ok(next) = action.get(b"Next") {
                    if file_backed || kind == Some(b"GoTo") {
                        return Err(unsupported(self.op, "chained local or file-backed link actions are not supported"));
                    }
                    self.validate_external_actions(next)?;
                }
                if kind == Some(b"GoTo") {
                    let source = action.get(b"D").map_err(|_| invalid(self.op, "missing link action destination"))?;
                    let target = self.prepare_destination(source, true)?;
                    let mut normalized = action.clone();
                    normalized.remove(b"D");
                    dictionary.set("A", Object::Dictionary(normalized));
                    Some(target)
                } else if file_backed {
                    if kind != Some(b"URI") || action.get(b"URI").and_then(Object::as_str).is_err() {
                        return Err(unsupported(self.op, "file repeat supports URI and local GoTo link actions only"));
                    }
                    dictionary.set("A", Object::Dictionary(action.clone()));
                    None
                } else {
                    None
                }
            }
            (None, None) => None,
        };
        if direct.is_some() {
            dictionary.remove(b"Dest");
        }
        Ok(LinkTemplate { dictionary, destination })
    }

    fn validate_external_actions(&self, next: &'a Object) -> Result<(), YamPdfError> {
        let mut pending = vec![next];
        let mut seen = BTreeSet::new();
        while let Some(action) = pending.pop() {
            (self.checkpoint)()?;
            let action = resolve(self.document, action, self.op)?;
            if !seen.insert(std::ptr::from_ref(action)) {
                continue;
            }
            match action {
                Object::Array(actions) => pending.extend(actions),
                Object::Dictionary(action) => {
                    if action.get(b"S").and_then(Object::as_name).ok() == Some(b"GoTo") {
                        return Err(unsupported(self.op, "chained local link actions are not supported"));
                    }
                    if let Ok(next) = action.get(b"Next") {
                        pending.push(next);
                    }
                }
                _ => return Err(invalid(self.op, "invalid chained link action")),
            }
        }
        Ok(())
    }

    fn prepare_destination(&mut self, value: &'a Object, action: bool) -> Result<Destination, YamPdfError> {
        let value = resolve(self.document, value, self.op)?;
        let value = match value {
            Object::Name(name) => {
                self.check_name_size(name)?;
                let catalog = self.catalog()?;
                let destinations = catalog.get(b"Dests").map_err(|_| invalid(self.op, "missing legacy named destinations"))?;
                let destinations = resolve(self.document, destinations, self.op)?.as_dict()
                    .map_err(|_| invalid(self.op, "invalid legacy destination dictionary"))?;
                destinations.get(name).map_err(|_| invalid(self.op, "unknown named destination"))?
            }
            Object::String(name, _) => {
                self.check_name_size(name)?;
                if self.tree.is_none() {
                    self.tree = Some(self.load_name_tree()?);
                }
                self.tree.as_ref().and_then(|tree| tree.get(name.as_slice()).copied())
                    .ok_or_else(|| invalid(self.op, "unknown named destination"))?
            }
            _ => value,
        };
        let value = resolve(self.document, value, self.op)?;
        let value = if let Object::Dictionary(description) = value {
            let target = description.get(b"D").map_err(|_| invalid(self.op, "named destination has no target"))?;
            resolve(self.document, target, self.op)?
        } else {
            value
        };
        let values = value.as_array().map_err(|_| unsupported(self.op, "repeat requires an explicit local page destination"))?;
        let target = values.first().and_then(|page| page.as_reference().ok())
            .ok_or_else(|| unsupported(self.op, "link destination is not a local page reference"))?;
        let slot = self.slots.get(&target).copied()
            .ok_or_else(|| invalid(self.op, "link destination does not refer to an active source page"))?;
        let mode = values.get(1).ok_or_else(|| invalid(self.op, "link destination has no view mode"))?;
        let mode = resolve(self.document, mode, self.op)?.as_name()
            .map_err(|_| invalid(self.op, "invalid link destination view mode"))?;
        // PDF Reference 1.7, table 8.2. Bounded view parameters stay cheap to copy.
        let parameters = match mode {
            b"Fit" | b"FitB" => 0,
            b"FitH" | b"FitV" | b"FitBH" | b"FitBV" => 1,
            b"XYZ" => 3,
            b"FitR" => 4,
            _ => return Err(unsupported(self.op, "unsupported link destination view mode")),
        };
        if values.len() != 2 + parameters {
            return Err(invalid(self.op, "link destination does not match its view mode"));
        }
        let mut normalized = Vec::with_capacity(values.len());
        normalized.push(Object::Null);
        normalized.push(Object::Name(mode.to_vec()));
        for parameter in &values[2..] {
            let parameter = resolve(self.document, parameter, self.op)?;
            if !matches!(parameter, Object::Null | Object::Integer(_) | Object::Real(_)) {
                return Err(invalid(self.op, "invalid link destination coordinate"));
            }
            normalized.push(parameter.clone());
        }
        Ok(Destination { slot, action, values: normalized })
    }

    fn catalog(&self) -> Result<&'a Dictionary, YamPdfError> {
        self.document.catalog().map_err(|_| invalid(self.op, "invalid source destination catalog"))
    }

    fn check_name_size(&self, name: &[u8]) -> Result<(), YamPdfError> {
        if name.len() > MAX_DESTINATION_NAME_BYTES {
            return Err(self.name_tree_limit("individual destination name byte limit"));
        }
        Ok(())
    }

    fn name_tree_limit(&self, limit: &str) -> YamPdfError {
        YamPdfError::new(INVALID_INPUT, self.op, format!("repeat exceeds the {limit}"))
    }

    fn load_name_tree(&self) -> Result<BTreeMap<&'a [u8], &'a Object>, YamPdfError> {
        let catalog = self.catalog()?;
        let mut index = NameTreeIndex::default();
        let Ok(trees) = catalog.get(b"Names") else { return Ok(index.names); };
        let trees = resolve(self.document, trees, self.op)?.as_dict()
            .map_err(|_| invalid(self.op, "invalid source name trees"))?;
        if let Ok(root) = trees.get(b"Dests") {
            self.visit_name_tree(root, 0, &mut index)?;
        }
        Ok(index.names)
    }

    fn visit_name_tree(
        &self, node: &'a Object, depth: usize, index: &mut NameTreeIndex<'a>,
    ) -> Result<(), YamPdfError> {
        (self.checkpoint)()?;
        if depth == MAX_NAME_TREE_DEPTH {
            return Err(invalid(self.op, "destination name tree is too deep"));
        }
        if index.nodes.len() == MAX_NAME_TREE_NODES {
            return Err(self.name_tree_limit("destination name tree node limit"));
        }
        let node = resolve(self.document, node, self.op)?.as_dict()
            .map_err(|_| invalid(self.op, "invalid destination name tree node"))?;
        if !index.nodes.insert(std::ptr::from_ref(node)) {
            return Err(invalid(self.op, "destination name tree revisits a node"));
        }
        if let Ok(entries) = node.get(b"Names") {
            let entries = resolve(self.document, entries, self.op)?.as_array()
                .map_err(|_| invalid(self.op, "invalid destination name tree entries"))?;
            if !entries.len().is_multiple_of(2) {
                return Err(invalid(self.op, "incomplete destination name tree pair"));
            }
            if entries.len() / 2 > MAX_NAME_TREE_ENTRIES - index.names.len() {
                return Err(self.name_tree_limit("destination name tree entry limit"));
            }
            for pair in entries.chunks_exact(2) {
                (self.checkpoint)()?;
                let key = resolve(self.document, &pair[0], self.op)?.as_str()
                    .map_err(|_| invalid(self.op, "invalid destination name tree key"))?;
                self.check_name_size(key)?;
                if key.len() > MAX_NAME_TREE_KEY_BYTES - index.key_bytes {
                    return Err(self.name_tree_limit("destination name tree aggregate key byte limit"));
                }
                index.key_bytes += key.len();
                if index.names.insert(key, &pair[1]).is_some() {
                    return Err(invalid(self.op, "duplicate destination name tree key"));
                }
            }
        }
        if let Ok(kids) = node.get(b"Kids") {
            let kids = resolve(self.document, kids, self.op)?.as_array()
                .map_err(|_| invalid(self.op, "invalid destination name tree children"))?;
            if kids.len() > MAX_NAME_TREE_NODES - index.nodes.len() {
                return Err(self.name_tree_limit("destination name tree node limit"));
            }
            for kid in kids {
                self.visit_name_tree(kid, depth + 1, index)?;
            }
        }
        Ok(())
    }

}

fn invalid(op: &str, detail: impl Into<String>) -> YamPdfError {
    YamPdfError::new(PDF_INVALID, op, detail)
}

fn unsupported(op: &str, detail: &'static str) -> YamPdfError {
    YamPdfError::new(UNSUPPORTED_CAPABILITY, op, detail)
}
