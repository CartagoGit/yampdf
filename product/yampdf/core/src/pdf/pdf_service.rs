//! PDF backend — structural operations via lopdf, pure in-process (no engine).
//! NO browser, NO Docker, NO external process: pure in-process PDF ops.
//! Parity contract (tested against the qpdf oracle):
//!  - merge preserves source MediaBoxes exactly (mixed sizes, order kept)
//!  - split uses 1-based public ranges ('1-3', '4', '5-')
//!  - inspect reports real page count, mm dimensions, encryption flag
//!  - damaged/invalid PDFs → PDF_INVALID; empty inputs → INVALID_INPUT
//! Signatures: modifying a PDF invalidates signatures (documented warning).

use lopdf::{decode_text_string, Dictionary, Document, LoadOptions, Object, ObjectId};
use std::collections::{BTreeMap, HashSet, VecDeque};
use std::time::{Duration, Instant};

use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT, IO_ERROR, PDF_INVALID};
use crate::contract::job_contract::{inline_pdf_limits, page_arrangement_limits, ImageOptimization, InlinePdfLimits};
use crate::pdf::image_dedup_service::{
    deduplicate_image_xobjects, deduplicate_image_xobjects_observing, image_identity, is_image_xobject,
    reencode_rgb_image_xobjects_at_quality_before,
};

#[path = "pdf_service/bounded_page_tree_service.rs"]
mod bounded_page_tree_service;
#[path = "pdf_service/bounded_pdf_writer_service.rs"]
pub(super) mod bounded_pdf_writer_service;
#[path = "pdf_service/bulk_merge_form_service.rs"]
mod bulk_merge_form_service;
#[cfg(feature = "pdf-signatures")]
pub(super) use bulk_merge_form_service::copy_unsigned_signing_form;
#[path = "pdf_service/bulk_merge_service.rs"]
mod bulk_merge_service;
pub use bulk_merge_service::{BulkMergeLimits, FileMergeReceipt, merge_files_to_path, merge_files_to_path_with_receipt};
#[path = "pdf_service/large_repeat_service.rs"]
mod large_repeat_service;
pub(crate) use large_repeat_service::preflight_repeat_destination;
pub use large_repeat_service::{LargeRepeatLimits, LargeRepeatResult, repeat_to_path};
#[path = "pdf_service/repeat_link_service.rs"]
mod repeat_link_service;
use repeat_link_service::{LinkDestinations, LinkTemplate, resolve as resolve_link_object};

#[path = "pdf_service/standard_font_service.rs"]
mod standard_font_service;
use standard_font_service::MergeFontPool;

const PT_PER_MM: f64 = 72.0 / 25.4;

/// The most pages a repeat may produce. Every page of a repeated document
/// is a page dictionary, so a job that asks for ten billion of them would
/// ask for ten billion dictionaries.
pub const MAX_REPEAT_PAGES: usize = crate::contract::job_contract::REPEAT_PAGE_LIMIT;
const MAX_OPTIMIZED_IMAGE_XOBJECTS: usize = 256;
const MAX_OPTIMIZED_DECODED_PIXELS: u64 = 64_000_000;
const MAX_OPTIMIZER_MEMORY_BYTES: u64 = 256 * 1024 * 1024;
const MAX_OPTIMIZER_TIME: Duration = Duration::from_secs(10);
/// Page-tree properties are inherited through a finite ancestor chain. Keep
/// malformed or unexpectedly deep trees from making property lookup unbounded.
const MAX_PAGE_ANCESTOR_DEPTH: usize = 128;
const INLINE_PAGE_ANCESTORS: usize = 16;
const MAX_CATALOG_FORM_NAMES: usize = 64;
const MAX_CATALOG_FORM_DEPTH: usize = 16;
const MAX_CATALOG_FORM_NODES: usize = 256;
const MAX_CATALOG_METADATA_ENTRIES: usize = 64;
const MAX_CATALOG_STRING_BYTES: usize = 4096;

/// The inherited properties materialized on pages imported into a flat tree.
const MERGE_INHERITED_PAGE_KEYS: [&[u8]; 5] = [
    b"MediaBox",
    b"CropBox",
    b"Rotate",
    b"UserUnit",
    b"Resources",
];

#[derive(Debug, Clone)]
pub struct InspectResult {
    pub pages: usize,
    pub boxes_mm: Vec<(f64, f64)>,
    pub encrypted: bool,
}

#[derive(Debug, Clone)]
pub struct CatalogInspectResult {
	pub inspection: InspectResult,
	pub catalog: CatalogInspection,
}

#[derive(Debug, Clone)]
pub struct CatalogInspection {
	pub metadata: BTreeMap<String, String>,
	pub form_names: Vec<String>,
	pub form_names_truncated: bool,
	pub page_labels: Vec<String>,
	pub bookmarks: Vec<(String, Option<usize>)>,
	pub attachments: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PageParity { All, Odd, Even }

/// One ordered, 1-based selection from `inputs[source_index]`.
/// `to: None` means the last source page. Rotation is clockwise degrees.
#[derive(Debug, Clone, Copy)]
pub struct PageSelection {
    pub source_index: usize,
    pub from: usize,
    pub to: Option<usize>,
    pub parity: PageParity,
    pub reverse: bool,
    pub rotation_degrees: u16,
}

struct PreparedArrangementSource {
    document: Document,
    page_ids: Vec<ObjectId>,
    selected_page_ids: Vec<ObjectId>,
    page_positions: BTreeMap<ObjectId, usize>,
    input_index: usize,
}

fn load(bytes: &[u8], op: &str) -> Result<Document, YamPdfError> {
    load_with_options(bytes, op, LoadOptions::default())
}

fn load_with_options(bytes: &[u8], op: &str, options: LoadOptions) -> Result<Document, YamPdfError> {
    if bytes.len() < 5 || &bytes[..5] != b"%PDF-" {
        return Err(YamPdfError::new(PDF_INVALID, op, "not a PDF (missing %PDF- header)"));
    }
    Document::load_mem_with_options(bytes, options)
        .map_err(|e| YamPdfError::new(PDF_INVALID, op, format!("damaged PDF: {e}").chars().take(300).collect::<String>()))
}

/// The box a reader SEES, in millimetres.
///
/// The declared MediaBox is not what is on the sheet: a page rotated 90 or
/// 270 degrees shows its sides the other way round, a page that declares a
/// /UserUnit is scaled by it, and a declared CropBox clips its visible area.
/// The page tree resolves these values independently.
fn physical_box_mm(doc: &Document, page_id: ObjectId) -> (f64, f64) {
    let mut boxes = PageBoxes::default();
    let _ = walk_page_ancestors(doc, page_id, |dict| {
        boxes.inherit(doc, dict);
        (boxes.crop.is_some() && boxes.media.is_some()).then_some(())
    });
    let [x0, y0, x1, y1] = boxes.visible().unwrap_or([0.0; 4]);
    let (w, h) = (x1 - x0, y1 - y0);
    // The rotation swaps the sides. A reader turns the page by the
    // rotation MODULO 360: a page turned -90 degrees is turned the same
    // way a page turned 270 degrees is, and a page turned 450 degrees is
    // turned the same way a page turned 90 degrees is.
    let rotate = inherited_number(doc, page_id, b"Rotate").unwrap_or(0.0) as i64;
    let rotate = rotate.rem_euclid(360);
    let (w, h) = if rotate == 90 || rotate == 270 { (h, w) } else { (w, h) };
    // The /UserUnit scales the page.
    let unit = inherited_number(doc, page_id, b"UserUnit").unwrap_or(1.0);
    let unit = if unit <= 0.0 { 1.0 } else { unit };
    (rounded_mm(w * unit), rounded_mm(h * unit))
}

/// A resolved PDF page box in points, including its origin.
fn resolved_page_box(doc: &Document, dictionary: &Dictionary, key: &[u8]) -> Option<[f64; 4]> {
    let [x0, y0, x1, y1] = dictionary.get_deref(key, doc).ok()?.as_array().ok()?.as_slice() else {
        return None;
    };
    let coordinate = |value: &Object| {
        doc.dereference(value).ok()?.1.as_float_f64().ok().filter(|value| value.is_finite())
    };
    let (x0, y0, x1, y1) = (coordinate(x0)?, coordinate(y0)?, coordinate(x1)?, coordinate(y1)?);
    Some([x0.min(x1), y0.min(y1), x0.max(x1), y0.max(y1)])
}

#[derive(Default)]
pub(super) struct PageBoxes {
    crop: Option<[f64; 4]>,
    media: Option<[f64; 4]>,
}

impl PageBoxes {
    /// Keep the nearest resolved rectangle for each key, skipping invalid entries.
    pub(super) fn inherit(&mut self, doc: &Document, dictionary: &Dictionary) {
        self.crop = self.crop.or_else(|| resolved_page_box(doc, dictionary, b"CropBox"));
        self.media = self.media.or_else(|| resolved_page_box(doc, dictionary, b"MediaBox"));
    }

    /// Clip to the medium (ISO 32000-1 §14.11.2). Retain the usable box when its
    /// counterpart is missing. Touching or disjoint boxes have no visible area.
    pub(super) fn visible(&self) -> Option<[f64; 4]> {
        let bounds = match (self.crop, self.media) {
            (Some(crop), Some(media)) => [
                crop[0].max(media[0]), crop[1].max(media[1]),
                crop[2].min(media[2]), crop[3].min(media[3]),
            ],
            (Some(bounds), None) | (None, Some(bounds)) => bounds,
            (None, None) => return None,
        };
        (bounds[0] < bounds[2] && bounds[1] < bounds[3]).then_some(bounds)
    }
}

fn rounded_mm(points: f64) -> f64 {
    (points / PT_PER_MM * 1000.0).round() / 1000.0
}

fn page_box_mm([x0, y0, x1, y1]: [f64; 4]) -> (f64, f64) {
    (rounded_mm(x1 - x0), rounded_mm(y1 - y0))
}

/// The size of an inherited box, in millimetres: (width, height).
fn inherited_box(doc: &Document, page_id: ObjectId, key: &[u8]) -> Option<(f64, f64)> {
    walk_page_ancestors(doc, page_id, |dict| resolved_page_box(doc, dict, key)).map(page_box_mm)
}

/// An inherited number: the page's own value, or the closest ancestor's.
fn inherited_number(doc: &Document, page_id: ObjectId, key: &[u8]) -> Option<f64> {
    walk_page_ancestors(doc, page_id, |dict| {
        dict.get_deref(key, doc).ok()?.as_float_f64().ok()
    })
}

/// The value a page INHERITS for a key: its own, or the closest
/// ancestor's. The merged tree is flat, so an inherited value has to be
/// written on the page itself.
fn inherited_value<'a>(doc: &'a Document, page_id: ObjectId, key: &[u8]) -> Option<&'a Object> {
    walk_page_ancestors(doc, page_id, |dict| dict.get(key).ok())
}

/// Normalize a public 1-based inclusive range, resolving an open end against
/// the source page count. Both split's string form and arrangePages use this.
fn normalize_page_range(from: usize, to: Option<usize>, page_count: usize) -> Option<(usize, usize)> {
    let to = to.unwrap_or(page_count);
    (from >= 1 && from <= to && to <= page_count).then_some((from, to))
}

fn walk_page_ancestors<'a, T>(
    doc: &'a Document,
    page_id: ObjectId,
    mut inspect: impl FnMut(&'a Dictionary) -> Option<T>,
) -> Option<T> {
    // These callers keep their established fallback for invalid input.
    walk_page_ancestors_checked(doc, page_id, |_, dictionary| inspect(dictionary)).ok().flatten()
}

/// Visit the page and the closest ancestors first, retaining the object ID
/// that owns an inline value. An absent parent ends the walk, while broken
/// references, revisits, and excessive depth are distinct from absence.
pub(crate) fn walk_page_ancestors_checked<'a, T>(
    doc: &'a Document,
    page_id: ObjectId,
    mut inspect: impl FnMut(ObjectId, &'a Dictionary) -> Option<T>,
) -> Result<Option<T>, &'static str> {
    let mut current = page_id;
    let mut inline_visited = [(0, 0); INLINE_PAGE_ANCESTORS];
    let mut inline_visited_len = 0;
    let mut overflow_visited: Option<HashSet<ObjectId>> = None;
    for depth in 0..MAX_PAGE_ANCESTOR_DEPTH {
        let object = doc.objects.get(&current).ok_or("page or /Parent object is missing")?;
        let (resolved_id, object) = doc.dereference(object).map_err(|_| "page or /Parent reference does not resolve")?;
        let owner = resolved_id.unwrap_or(current);
        if inline_visited[..inline_visited_len].contains(&owner)
            || overflow_visited.as_ref().is_some_and(|visited| visited.contains(&owner))
        {
            return Err("repeated page tree /Parent");
        }
        if inline_visited_len < INLINE_PAGE_ANCESTORS {
            inline_visited[inline_visited_len] = owner;
            inline_visited_len += 1;
        } else {
            overflow_visited.get_or_insert_with(HashSet::new).insert(owner);
        }
        let dictionary = object.as_dict().map_err(|_| "page or /Parent is not a dictionary")?;
        if depth > 0 && !matches!(dictionary.get_deref(b"Type", doc).and_then(Object::as_name), Ok(b"Pages")) {
            return Err("page tree /Parent is not a /Pages node");
        }
        if let Some(value) = inspect(owner, dictionary) {
            return Ok(Some(value));
        }
        match dictionary.get(b"Parent").ok() {
            None | Some(Object::Null) => return Ok(None),
            Some(Object::Reference(parent)) => current = *parent,
            Some(_) => return Err("page tree /Parent is not a reference"),
        }
    }
    Err("page tree /Parent depth exceeds the limit")
}

/// Inspect real page count, dimensions (mm) and encryption — no engine.
pub fn inspect(bytes: &[u8], op: &str) -> Result<InspectResult, YamPdfError> {
    Ok(inspect_document(&load(bytes, op)?))
}

pub fn inspect_catalog(bytes: &[u8], op: &str) -> Result<CatalogInspectResult, YamPdfError> {
    let doc = load(bytes, op)?;
    let pages = doc.get_pages();
    Ok(CatalogInspectResult {
        inspection: inspect_pages(&doc, &pages),
        catalog: catalog_for_document(&doc, &pages),
    })
}

fn inspect_document(doc: &Document) -> InspectResult {
    inspect_pages(doc, &doc.get_pages())
}

fn inspect_pages(doc: &Document, pages: &BTreeMap<u32, ObjectId>) -> InspectResult {
    let boxes_mm = pages.values().map(|id| physical_box_mm(doc, *id)).collect();
    InspectResult { pages: pages.len(), boxes_mm, encrypted: doc.is_encrypted() }
}

fn catalog_for_document(doc: &Document, pages: &BTreeMap<u32, ObjectId>) -> CatalogInspection {
	let metadata = doc.trailer.get(b"Info").ok()
		.and_then(|info| doc.dereference(info).ok().map(|(_, object)| object))
		.and_then(|object| object.as_dict().ok())
		.map(|info| info.iter().take(MAX_CATALOG_METADATA_ENTRIES).filter_map(|(key, value)| {
			let raw = match value { Object::String(raw, _) => raw, _ => return None };
			if raw.len() > MAX_CATALOG_STRING_BYTES || key.len() > MAX_CATALOG_STRING_BYTES { return None; }
			let text = bounded_catalog_text(value)?;
			let key = String::from_utf8_lossy(key);
			if key.len() > MAX_CATALOG_STRING_BYTES { return None; }
			let key = key.into_owned();
			Some((key, text))
		}).collect())
		.unwrap_or_default();
	let mut form_names = Vec::new();
	let mut form_names_truncated = false;
	let mut page_labels = Vec::new();
	let mut bookmarks = Vec::new();
	let mut attachments = Vec::new();
	if let Ok(catalog) = doc.catalog() {
        if let Ok(names) = catalog.get_deref(b"Names", doc).and_then(Object::as_dict) {
            if let Ok(root) = names.get(b"EmbeddedFiles") {
                attachments = catalog_tree_pairs(doc, root, b"Names").into_iter()
                    .filter_map(|(name, _)| bounded_catalog_text(doc.dereference(name).ok()?.1))
                    .collect();
            }
        }
        bookmarks = catalog_bookmarks(doc, catalog, pages);
        if let Ok(root) = catalog.get(b"PageLabels") {
            page_labels = catalog_tree_pairs(doc, root, b"Nums").into_iter()
                .filter_map(|(key, value)| {
                    let index = doc.dereference(key).ok()?.1.as_i64().ok()?;
                    let label = doc.dereference(value).ok()?.1.as_dict().ok()?;
                    let prefix = label.get_deref(b"P", doc).ok().and_then(bounded_catalog_text)
                        .unwrap_or_default();
                    Some(format!("{index}:{prefix}"))
                })
                .collect();
        }
		if let Ok(acroform) = catalog.get_deref(b"AcroForm", doc).and_then(Object::as_dict) {
			if let Ok(fields) = acroform.get_deref(b"Fields", doc).and_then(Object::as_array) {
				let mut queue: Vec<(ObjectId, usize)> = Vec::new();
				let mut examined = 0;
				for field in fields.iter() {
					examined += 1;
					if examined > MAX_CATALOG_FORM_NODES { form_names_truncated = true; break; }
					if let Object::Reference(id) = field { queue.push((*id, 0)); }
				}
				let mut visited = HashSet::new();
				while let Some((field, depth)) = queue.pop() {
					if visited.len() >= MAX_CATALOG_FORM_NODES { form_names_truncated = true; break; }
					if form_names.len() >= MAX_CATALOG_FORM_NAMES { form_names_truncated = true; break; }
					if !visited.insert(field) { form_names_truncated = true; continue; }
					let Some(raw) = doc.objects.get(&field) else { continue };
					let Ok((_, object)) = doc.dereference(raw) else { continue };
					let Ok(dictionary) = object.as_dict() else { continue };
					if let Some(name) = dictionary.get_deref(b"T", doc).ok().and_then(bounded_catalog_text) {
						form_names.push(name);
					} else if dictionary.has(b"T") {
						form_names_truncated = true;
					}
					if depth < MAX_CATALOG_FORM_DEPTH {
						if let Ok(kids) = dictionary.get_deref(b"Kids", doc).and_then(Object::as_array) {
							for kid in kids.iter() {
								examined += 1;
								if examined > MAX_CATALOG_FORM_NODES { form_names_truncated = true; break; }
								if let Object::Reference(id) = kid { queue.push((*id, depth + 1)); }
							}
						} else if dictionary.has(b"Kids") {
							form_names_truncated = true;
						}
					} else if dictionary.has(b"Kids") { form_names_truncated = true; }
				}
			}
		}
	}
	CatalogInspection { metadata, form_names, form_names_truncated, page_labels, bookmarks, attachments }
}

fn bounded_catalog_text(value: &Object) -> Option<String> {
	let raw = match value { Object::String(raw, _) => raw, _ => return None };
	if raw.len() > MAX_CATALOG_STRING_BYTES { return None; }
	let text = decode_text_string(value).ok()?;
	(text.len() <= MAX_CATALOG_STRING_BYTES).then_some(text)
}

fn catalog_tree_pairs<'a>(
    doc: &'a Document,
    root: &'a Object,
    leaf_key: &[u8],
) -> Vec<(&'a Object, &'a Object)> {
    let mut pending = vec![(std::slice::from_ref(root), 0)];
    let mut budget = MAX_CATALOG_FORM_NODES;
    let mut seen = HashSet::new();
    let mut pairs = Vec::new();
    while let Some((nodes, depth)) = pending.pop() {
        let Some((node, siblings)) = nodes.split_first() else { continue };
        if budget == 0 {
            break;
        }
        budget -= 1;
        pending.push((siblings, depth));
        let Ok((id, object)) = doc.dereference(node) else { continue };
        if id.is_some_and(|id| !seen.insert(id)) {
            continue;
        }
        let Ok(dict) = object.as_dict() else { continue };
        if let Ok(entries) = dict.get_deref(leaf_key, doc).and_then(Object::as_array) {
            for pair in entries.chunks_exact(2).take(budget) {
                budget -= 1;
                pairs.push((&pair[0], &pair[1]));
                if pairs.len() == MAX_CATALOG_FORM_NAMES {
                    return pairs;
                }
            }
        }
        if depth < MAX_CATALOG_FORM_DEPTH {
            if let Ok(kids) = dict.get_deref(b"Kids", doc).and_then(Object::as_array) {
                pending.push((kids, depth + 1));
            }
        }
    }
    pairs
}

fn catalog_destination_page(
    doc: &Document,
    value: &Object,
    pages: &BTreeMap<ObjectId, usize>,
    names: &BTreeMap<&[u8], &Object>,
    legacy: Option<&Dictionary>,
) -> Option<usize> {
    let (_, mut destination) = doc.dereference(value).ok()?;
    match destination {
        Object::Name(name) if name.len() <= MAX_CATALOG_STRING_BYTES => {
            destination = legacy?.get_deref(name, doc).ok()?;
        }
        Object::String(name, _) if name.len() <= MAX_CATALOG_STRING_BYTES => {
            destination = doc.dereference(names.get(name.as_slice())?).ok()?.1;
        }
        _ => {}
    }
    if let Object::Dictionary(dictionary) = destination {
        destination = dictionary.get_deref(b"D", doc).ok()?;
    }
    let page = doc.dereference(destination.as_array().ok()?.first()?).ok()?.0?;
    pages.get(&page).copied()
}

fn catalog_bookmarks(
    doc: &Document,
    catalog: &Dictionary,
    pages: &BTreeMap<u32, ObjectId>,
) -> Vec<(String, Option<usize>)> {
    let Some(first) = catalog.get_deref(b"Outlines", doc).and_then(Object::as_dict)
        .and_then(|outlines| outlines.get(b"First")).ok() else { return Vec::new() };
    let pages = pages.iter().map(|(&page, &id)| (id, page as usize)).collect();
    let legacy = catalog.get_deref(b"Dests", doc).and_then(Object::as_dict).ok();
    let names = catalog.get_deref(b"Names", doc).and_then(Object::as_dict)
        .and_then(|names| names.get(b"Dests"))
        .map(|root| catalog_tree_pairs(doc, root, b"Names"))
        .unwrap_or_default()
        .into_iter()
        .filter_map(|(name, value)| {
            let name = doc.dereference(name).ok()?.1.as_str().ok()?;
            (name.len() <= MAX_CATALOG_STRING_BYTES).then_some((name, value))
        })
        .collect();
    let mut pending = vec![(first, 0)];
    let mut seen = HashSet::new();
    let mut bookmarks = Vec::new();
    for _ in 0..MAX_CATALOG_FORM_NODES {
        let Some((next, depth)) = pending.pop() else { break };
        let Ok((id, node)) = doc.dereference(next) else { continue };
        if id.is_some_and(|id| !seen.insert(id)) {
            continue;
        }
        let Ok(item) = node.as_dict() else { continue };
        let title = item.get_deref(b"Title", doc).ok().and_then(bounded_catalog_text)
            .unwrap_or_default();
        let destination = item.get(b"Dest").ok()
            .or_else(|| {
                let action = item.get_deref(b"A", doc).ok()?.as_dict().ok()?;
                if action.get_deref(b"S", doc).ok()?.as_name().ok()? != b"GoTo" {
                    return None;
                }
                action.get(b"D").ok()
            })
            .and_then(|value| catalog_destination_page(doc, value, &pages, &names, legacy));
        bookmarks.push((title, destination));
        if bookmarks.len() == MAX_CATALOG_FORM_NAMES {
            break;
        }
        if let Ok(sibling) = item.get(b"Next") {
            pending.push((sibling, depth));
        }
        if depth < MAX_CATALOG_FORM_DEPTH {
            if let Ok(child) = item.get(b"First") {
                pending.push((child, depth + 1));
            }
        }
    }
    bookmarks
}

/// Remap every indirect reference in `obj` through `mapping` (in place).
fn remap(obj: &mut Object, mapping: &BTreeMap<ObjectId, ObjectId>) -> usize {
    match obj {
        Object::Reference(id) => mapping.get(id).map_or(0, |new_id| {
            *id = *new_id;
            1
        }),
        Object::Array(items) => items.iter_mut().map(|item| remap(item, mapping)).sum(),
        Object::Dictionary(dict) => dict.iter_mut().map(|(_, item)| remap(item, mapping)).sum(),
        Object::Stream(stream) => stream.dict.iter_mut().map(|(_, item)| remap(item, mapping)).sum(),
        _ => 0,
    }
}

/// Load one source with the caller's decompression cap and indexed diagnostics.
/// Page-graph validation follows resource limits in the file-backed caller.
fn load_merge_source(
    bytes: &[u8],
    operation: &str,
    input_index: usize,
    max_decompressed_stream_bytes: usize,
) -> Result<Document, YamPdfError> {
    let src = load_with_options(
        bytes,
        operation,
        LoadOptions::with_max_decompressed_size(max_decompressed_stream_bytes),
    ).map_err(|error| {
        let message = if error.message.starts_with("not ") {
            format!("is {}", error.message)
        } else {
            error.message
        };
        YamPdfError::new(
            error.code,
            error.operation,
            format!("input {input_index} {message}"),
        )
    })?;
    if src.is_encrypted() {
        return Err(YamPdfError::new(
            PDF_INVALID,
            operation,
            format!("input {input_index} is encrypted; decrypt first"),
        ));
    }
    Ok(src)
}

/// The per-source mapping and inherited page values needed for a single-pass
/// object import. IDs come from the caller, so a later sink can allocate IDs
/// without owning a lopdf `Document`.
struct MergeSourceImportPlan {
    mapping: BTreeMap<ObjectId, ObjectId>,
    inherited_pages: BTreeMap<ObjectId, Vec<(&'static [u8], Object)>>,
    page_ids: Vec<ObjectId>,
    selected_ids: Option<std::collections::BTreeSet<ObjectId>>,
    alias_source_ids: std::collections::BTreeSet<ObjectId>,
}

fn prepare_merge_source_import<F, C>(
    src: &Document,
    source_pages: Vec<ObjectId>,
    operation: &str,
    input_index: usize,
    selected_ids: Option<std::collections::BTreeSet<ObjectId>>,
    mut allocate_id: F,
    mut charge_inherited: C,
) -> Result<MergeSourceImportPlan, YamPdfError>
where
    F: FnMut(ObjectId, &Object) -> Result<(ObjectId, bool), YamPdfError>,
    C: FnMut(&[u8], &Object) -> Result<(), YamPdfError>,
{
    let mut mapping = BTreeMap::new();
    let mut alias_source_ids = std::collections::BTreeSet::new();
    for (&old_id, object) in &src.objects {
        if selected_ids.as_ref().is_some_and(|ids| !ids.contains(&old_id)) {
            continue;
        }
        let (new_id, is_alias) = allocate_id(old_id, object)?;
        mapping.insert(old_id, new_id);
        if is_alias {
            alias_source_ids.insert(old_id);
        }
    }

    let mut inherited_pages = BTreeMap::new();
    let mut page_ids = Vec::new();
    for old_page_id in source_pages {
        let source_page = src
            .get_object(old_page_id)
            .and_then(Object::as_dict)
            .map_err(|error| YamPdfError::new(
                PDF_INVALID,
                operation,
                format!("input {input_index} has an invalid page {old_page_id:?}: {error}"),
            ))?;
        let new_page_id = *mapping.get(&old_page_id).ok_or_else(|| YamPdfError::new(
            PDF_INVALID,
            operation,
            format!("input {input_index} has a page {old_page_id:?} with no imported object"),
        ))?;
        let mut inherited = Vec::new();
        for key in MERGE_INHERITED_PAGE_KEYS {
            if source_page.get(key).is_err() {
                if let Some(value) = inherited_value(src, old_page_id, key) {
                    charge_inherited(key, value)?;
                    inherited.push((key, value.clone()));
                }
            }
        }
        if source_page.get(b"MediaBox").is_err()
            && inherited.iter().all(|(key, _)| *key != b"MediaBox")
        {
            return Err(YamPdfError::new(
                PDF_INVALID,
                operation,
                format!("input {input_index} page {old_page_id:?} has no MediaBox"),
            ));
        }
        if !inherited.is_empty() {
            inherited_pages.insert(new_page_id, inherited);
        }
        page_ids.push(new_page_id);
    }

    Ok(MergeSourceImportPlan {
        mapping,
        inherited_pages,
        page_ids,
        selected_ids,
        alias_source_ids,
    })
}

/// Transform and emit each selected source object once. Page inheritance is
/// materialized before its references are remapped, matching flat page trees.
fn emit_merge_source<F>(
    src: Document,
    plan: MergeSourceImportPlan,
    operation: &str,
    mut emit: F,
) -> Result<MergeSourceImport, YamPdfError>
where
    F: FnMut(ObjectId, Object) -> Result<(), YamPdfError>,
{
    let MergeSourceImportPlan { mapping, mut inherited_pages, page_ids, selected_ids, alias_source_ids } = plan;
    let mut objects = 0;
    let mut references = 0;
    for (old_id, mut object) in src.objects {
        if selected_ids.as_ref().is_some_and(|ids| !ids.contains(&old_id))
            || alias_source_ids.contains(&old_id)
        {
            continue;
        }
        let new_id = mapping[&old_id];
        if let Some(inherited) = inherited_pages.remove(&new_id) {
            let page = object.as_dict_mut().map_err(|_| {
                YamPdfError::new(PDF_INVALID, operation, "page object is not a dictionary")
            })?;
            for (key, value) in inherited {
                page.set(key, value);
            }
        }
        references += remap(&mut object, &mapping);
        emit(new_id, object)?;
        objects += 1;
    }
    Ok(MergeSourceImport { page_ids, objects, references })
}

struct MergeSourceImport {
    page_ids: Vec<ObjectId>,
    objects: usize,
    references: usize,
}

pub fn optimize_rendered_pdf(bytes: &[u8], op: &str) -> Result<Vec<u8>, YamPdfError> {
    // Keep the legacy entry point's lossy quality-98 intent for existing
    // callers. New job contracts select a policy explicitly in the planner.
    let lossy = optimize_rendered_pdf_with_policy(
        bytes,
        &ImageOptimization::Lossy { quality_percent: 98 },
        op,
    )?;
    optimize_owned_rendered_pdf(lossy, &ImageOptimization::Lossless, op)
}

/// Apply the caller's validated render image policy. Lossy candidates are
/// staged on a private document and committed only when the complete PDF is
/// smaller and its page geometry is unchanged.
pub fn optimize_rendered_pdf_with_policy(
    bytes: &[u8], policy: &ImageOptimization, op: &str,
) -> Result<Vec<u8>, YamPdfError> {
    Ok(optimized_render_candidate(bytes, policy, op, Instant::now)?
        .unwrap_or_else(|| bytes.to_vec()))
}

/// Retain the renderer's allocation when the requested policy keeps its output.
pub(crate) fn optimize_owned_rendered_pdf(
    bytes: Vec<u8>,
    policy: &ImageOptimization,
    op: &str,
) -> Result<Vec<u8>, YamPdfError> {
    optimize_owned_rendered_pdf_with_commit_clock(bytes, policy, op, Instant::now)
}

fn optimize_owned_rendered_pdf_with_commit_clock(
    bytes: Vec<u8>,
    policy: &ImageOptimization,
    op: &str,
    commit_clock: impl FnOnce() -> Instant,
) -> Result<Vec<u8>, YamPdfError> {
    Ok(optimized_render_candidate(&bytes, policy, op, commit_clock)?.unwrap_or(bytes))
}

fn optimized_render_candidate(
    bytes: &[u8],
    policy: &ImageOptimization,
    op: &str,
    commit_clock: impl FnOnce() -> Instant,
) -> Result<Option<Vec<u8>>, YamPdfError> {
    let deadline = Instant::now() + MAX_OPTIMIZER_TIME;
    if matches!(policy, ImageOptimization::None) {
        return Ok(None);
    }
    if matches!(policy, ImageOptimization::Lossless) {
        if bytes.len() as u64 > MAX_OPTIMIZER_MEMORY_BYTES / 4 { return Ok(None); }
        let doc = load(bytes, op)?;
        if doc.is_encrypted() {
            return Err(YamPdfError::new(PDF_INVALID, op, "the source is encrypted; decrypt first"));
        }
        if !within_optimizer_budget(&doc, bytes.len(), deadline) { return Ok(None); }
        let original_info = inspect_document(&doc);
        let original_version = doc.version.clone();
        let mut original_images = HashSet::new();
        let mut candidate_doc = doc;
        let dedup = deduplicate_image_xobjects_observing(&mut candidate_doc, |_, identity| {
            original_images.insert(identity);
        });
        if dedup.deduplicated_images == 0 || Instant::now() >= deadline { return Ok(None); }
        let mut candidate = Vec::new();
        candidate_doc.save_to(&mut candidate).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("image optimization save: {e}")))?;
        if candidate.len() >= bytes.len() || Instant::now() >= deadline { return Ok(None); }
        let Ok(parsed_candidate) = load(&candidate, op) else { return Ok(None); };
        let after = inspect_document(&parsed_candidate);
        if parsed_candidate.version != original_version
            || after.pages != original_info.pages
            || after.boxes_mm != original_info.boxes_mm
            || after.encrypted != original_info.encrypted
            || !image_identities(&parsed_candidate).iter().all(|identity| original_images.contains(identity))
        {
            return Ok(None);
        }
        if commit_clock() >= deadline { return Ok(None); }
        return Ok(Some(candidate));
    }
    if bytes.len() as u64 > MAX_OPTIMIZER_MEMORY_BYTES / 4 { return Ok(None); }
    let mut doc = load(bytes, op)?;
    if doc.is_encrypted() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the source is encrypted; decrypt first"));
    }
    let original = inspect_document(&doc);
    let original_version = doc.version.clone();
    let original_image_metadata = image_metadata(&doc);
    let Some(original_page_resources) = page_resources(&doc) else { return Ok(None); };
    match policy {
        ImageOptimization::None | ImageOptimization::Lossless => unreachable!(),
        ImageOptimization::Lossy { quality_percent } => {
            if !within_optimizer_budget(&doc, bytes.len(), deadline) { return Ok(None); }
            let result = reencode_rgb_image_xobjects_at_quality_before(&mut doc, *quality_percent, Some(deadline));
            if result.images_encoded == 0 || result.deadline_exceeded || Instant::now() >= deadline { return Ok(None); }
        }
    }
    let mut candidate = Vec::new();
    doc.save_to(&mut candidate).map_err(|e| YamPdfError::new(IO_ERROR, op, format!("image optimization save: {e}")))?;
    if candidate.len() >= bytes.len() || Instant::now() >= deadline {
        return Ok(None);
    }
    let Ok(candidate_doc) = load(&candidate, op) else { return Ok(None); };
    let after = inspect_document(&candidate_doc);
    if after.pages != original.pages || after.boxes_mm != original.boxes_mm || after.encrypted != original.encrypted {
        return Ok(None);
    }
    if candidate_doc.version != original_version
        || image_metadata(&candidate_doc) != original_image_metadata
        || page_resources(&candidate_doc).as_ref() != Some(&original_page_resources)
    {
        return Ok(None);
    }
    if commit_clock() >= deadline {
        return Ok(None);
    }
    Ok(Some(candidate))
}

fn image_identities(doc: &Document) -> HashSet<[u8; 32]> {
    doc.objects.keys().filter_map(|id| {
        is_image_xobject(doc.objects.get(id)?)
            .then(|| image_identity(doc, *id))
            .flatten()
    }).collect()
}

fn within_optimizer_budget(doc: &Document, source_bytes: usize, deadline: Instant) -> bool {
    let mut count = 0usize;
    let mut pixels = 0u64;
    for object in doc.objects.values() {
        if Instant::now() >= deadline { return false; }
        let Ok(stream) = object.as_stream() else { continue };
        if stream.dict.get(b"Subtype").ok().and_then(|v| v.as_name().ok()) != Some(b"Image" as &[u8]) { continue; }
        count += 1;
        if count > MAX_OPTIMIZED_IMAGE_XOBJECTS { return false; }
        let Ok(width) = stream.dict.get(b"Width").and_then(Object::as_i64) else { return false };
        let Ok(height) = stream.dict.get(b"Height").and_then(Object::as_i64) else { return false };
        let (Ok(width), Ok(height)) = (u64::try_from(width), u64::try_from(height)) else { return false };
        let Some(area) = width.checked_mul(height) else { return false };
        let Some(total) = pixels.checked_add(area) else { return false };
        pixels = total;
        // Source bytes, working document and a serialized candidate can each
        // coexist; per-image decoded and fidelity buffers add several bytes
        // per pixel. Fall back before allocating the candidate when this
        // conservative bound cannot fit.
        let estimated_bytes = (source_bytes as u64).saturating_mul(4).saturating_add(pixels.saturating_mul(8));
        if pixels > MAX_OPTIMIZED_DECODED_PIXELS || estimated_bytes > MAX_OPTIMIZER_MEMORY_BYTES { return false; }
    }
    true
}

fn image_metadata(doc: &Document) -> Vec<(ObjectId, Dictionary)> {
    doc.objects.iter().filter_map(|(id, object)| {
        let stream = object.as_stream().ok()?;
        if stream.dict.get(b"Subtype").ok().and_then(|value| value.as_name().ok()) != Some(b"Image" as &[u8]) {
            return None;
        }
        let mut metadata = stream.dict.clone();
        metadata.remove(b"Filter");
        metadata.remove(b"Length");
        Some((*id, metadata))
    }).collect()
}

fn page_resources(doc: &Document) -> Option<Vec<(ObjectId, Object)>> {
    let mut snapshot = Vec::new();
    for page_id in doc.get_pages().into_values() {
        let mut resources = None;
        walk_page_ancestors_checked(doc, page_id, |_, dictionary| {
            resources = resources.or_else(|| dictionary.get(b"Resources").ok());
            None::<()>
        }).ok()?;
        if let Some(resources) = resources {
            snapshot.push((page_id, resources.clone()));
        }
    }
    Some(snapshot)
}

/// Concatenate PDFs in order; mixed sizes preserve source MediaBoxes.
/// Pure in-process page-tree merge: objects are renumbered into the output
/// document, references remapped, page order and boxes untouched. Inherited
/// MediaBox/Resources are materialized per page using the per-input mapping.
pub fn merge(inputs: &[Vec<u8>], op: &str) -> Result<Vec<u8>, YamPdfError> {
    merge_bytes(inputs, op)
}

/// Merge owned or borrowed PDF byte buffers without touching the filesystem.
pub fn merge_bytes<T: AsRef<[u8]>>(inputs: &[T], op: &str) -> Result<Vec<u8>, YamPdfError> {
    save_page_document(merge_document(inputs, op, false, None)?, op)
}

pub(crate) struct InlineMergeResult {
    pub pdf: Vec<u8>,
    pub inspection: Option<InspectResult>,
    pub metrics: Option<InlineMergeMetrics>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct InlineMergeMetrics {
    decoded_documents: usize,
    decoded_bytes: usize,
    source_pages: usize,
    source_object_ids: usize,
    imported_objects: usize,
    remapped_references: usize,
    cumulative_estimated_parsed_graph_bytes: usize,
    estimated_output_graph_bytes: usize,
    // Conservative peak using graph-accounting weights. Excludes buffers, parser scratch, and RSS.
    estimated_peak_retained_graph_bytes: usize,
    output_bytes: usize,
}

pub(crate) fn merge_inline_bytes(
    inputs: &[Vec<u8>],
    inspect_merged: bool,
    measure: bool,
    op: &str,
) -> Result<InlineMergeResult, YamPdfError> {
    let mut budget = MergeGraphBudget::default();
    let document = merge_document(inputs, op, false, Some(&mut budget))?;
    let inspection = inspect_merged.then(|| inspect_document(&document));
    let estimated_output_graph_bytes =
        measure.then(|| estimated_document_graph_bytes(&document, budget.pages));
    let pdf = save_page_document(document, op)?;
    let metrics = estimated_output_graph_bytes.map(|output_graph_bytes| InlineMergeMetrics {
        decoded_documents: budget.decoded_documents,
        decoded_bytes: inputs.iter().map(Vec::len).sum(),
        source_pages: budget.pages,
        source_object_ids: budget.object_ids,
        imported_objects: budget.imported_objects,
        remapped_references: budget.remapped_references,
        cumulative_estimated_parsed_graph_bytes: budget.estimated_parsed_graph_bytes,
        estimated_output_graph_bytes: output_graph_bytes,
        estimated_peak_retained_graph_bytes: budget.estimated_graph_bytes.max(output_graph_bytes),
        output_bytes: pdf.len(),
    });
    Ok(InlineMergeResult { pdf, inspection, metrics })
}

/// Concatenate corresponding pages across documents (A1, B1, A2, B2), then
/// continue with the documents that have extra pages. Source objects are
/// copied once per document, just like a normal merge.
pub fn interleave(inputs: &[Vec<u8>], op: &str) -> Result<Vec<u8>, YamPdfError> {
    save_page_document(merge_document(inputs, op, true, None)?, op)
}

#[derive(Default)]
struct MergeGraphBudget {
    pages: usize,
    object_ids: usize,
    estimated_graph_bytes: usize,
    estimated_parsed_graph_bytes: usize,
    decoded_documents: usize,
    imported_objects: usize,
    remapped_references: usize,
}

impl MergeGraphBudget {
    // Both temporary page lists and the final flat page-tree reference.
    const PAGE_INDEX_AND_KID_BYTES: usize = 128;
    // The indirect-object record, source-to-output mapping, and prune/xref indexes.
    const OBJECT_INDEX_BYTES: usize = 96;
    // Work lists and hash entries used if a stream becomes a dedup candidate.
    const STREAM_INDEX_BYTES: usize = 128;
    const OUTPUT_ROOT_BYTES: usize = 512;

    fn charge(counter: &mut usize, amount: usize, limit: usize, field: &str, index: usize, op: &str) -> Result<(), YamPdfError> {
        *counter = match counter.checked_add(amount) {
            Some(total) if total <= limit => total,
            _ => return Err(YamPdfError::new(INVALID_INPUT, op, format!("inputsBase64[{index}] exceeds {field} ({limit})"))),
        };
        Ok(())
    }

    fn source_pages(&mut self, src: &Document, index: usize, op: &str, limits: &InlinePdfLimits) -> Result<Vec<ObjectId>, YamPdfError> {
        Self::charge(&mut self.object_ids, src.objects.len(), limits.object_ids, "objectIds", index, op)?;
        if index == 0 {
            self.charge_bytes(Self::OUTPUT_ROOT_BYTES, index, op)?;
        }
        let previous_charge = self.estimated_graph_bytes;
        for object in src.objects.values() {
            self.charge_bytes(indexed_object_bytes(object), index, op)?;
        }
        let mut pages = Vec::new();
        for page in src.page_iter() {
            Self::charge(&mut self.pages, 1, limits.pages, "pages", index, op)?;
            self.charge_bytes(Self::PAGE_INDEX_AND_KID_BYTES, index, op)?;
            pages.push(page);
        }
        self.estimated_parsed_graph_bytes += self.estimated_graph_bytes - previous_charge;
        self.decoded_documents += 1;
        Ok(pages)
    }

    fn charge_bytes(&mut self, amount: usize, index: usize, op: &str) -> Result<(), YamPdfError> {
        Self::charge(&mut self.estimated_graph_bytes, amount, inline_pdf_limits().0.estimated_graph_bytes, "estimatedGraphBytes", index, op)
    }
}

fn dictionary_entry_bytes(key: &[u8], value: &Object) -> usize {
    32usize.saturating_add(key.len()).saturating_add(estimated_object_bytes(value))
}

fn indexed_object_bytes(object: &Object) -> usize {
    let cost = MergeGraphBudget::OBJECT_INDEX_BYTES.saturating_add(estimated_object_bytes(object));
    if matches!(object, Object::Stream(_)) {
        cost.saturating_add(MergeGraphBudget::STREAM_INDEX_BYTES)
    } else {
        cost
    }
}

fn graph_overhead_bytes(page_count: usize) -> usize {
    MergeGraphBudget::OUTPUT_ROOT_BYTES
        .saturating_add(page_count.saturating_mul(MergeGraphBudget::PAGE_INDEX_AND_KID_BYTES))
}

/// Platform-independent accounting weights for retained object nodes, map entries,
/// PDF byte strings, stream bodies, and copied inherited dictionaries. This is a
/// graph estimate. Input bytes, PDF parser scratch, serialized output and allocator
/// RSS are distinct.
fn estimated_object_bytes(object: &Object) -> usize {
    fn dictionary_bytes(dict: &Dictionary) -> usize {
        dict.iter().fold(0usize, |cost, (key, value)| {
            cost.saturating_add(dictionary_entry_bytes(key, value))
        })
    }

    let payload = match object {
        Object::Name(bytes) | Object::String(bytes, _) => bytes.len(),
        Object::Array(items) => items.iter().map(estimated_object_bytes).fold(0usize, usize::saturating_add),
        Object::Dictionary(dict) => dictionary_bytes(dict),
        Object::Stream(stream) => dictionary_bytes(&stream.dict).saturating_add(stream.content.len()),
        _ => 0,
    };
    64usize.saturating_add(payload)
}

/// Estimate the source graph retained while a regular-file merge imports one
/// parsed document. Keep weights aligned with inline merge accounting.
pub(super) fn estimated_document_graph_bytes(doc: &Document, page_count: usize) -> usize {
    doc.objects.values().map(indexed_object_bytes)
        .fold(graph_overhead_bytes(page_count), usize::saturating_add)
}

fn merge_document<T: AsRef<[u8]>>(
    inputs: &[T],
    op: &str,
    interleaved: bool,
    mut budget: Option<&mut MergeGraphBudget>,
) -> Result<Document, YamPdfError> {
    if inputs.is_empty() {
        return Err(YamPdfError::new(INVALID_INPUT, op, "merge requires at least one input"));
    }
    let mut out = Document::with_version("1.0");
    let mut fonts = MergeFontPool::default();
    let mut pages_by_input: Vec<Vec<ObjectId>> = Vec::with_capacity(inputs.len());

    for (input_index, bytes) in inputs.iter().enumerate() {
        let src = load(bytes.as_ref(), op).map_err(|error| {
            let message = if error.message.starts_with("not ") {
                format!("is {}", error.message)
            } else {
                error.message
            };
            YamPdfError::new(
                error.code,
                error.operation,
                format!("input {input_index} {message}"),
            )
        })?;
        if src.is_encrypted() {
            return Err(YamPdfError::new(
                PDF_INVALID,
                op,
                format!("input {input_index} is encrypted; decrypt first"),
            ));
        }
        let source_pages = if let Some(budget) = &mut budget {
            let pages = budget.source_pages(&src, input_index, op, inline_pdf_limits().0)?;
            validate_merge_source(&src, op, input_index)?;
            pages
        } else {
            validate_merge_source(&src, op, input_index)?;
            src.page_iter().collect()
        };
        preserve_pdf_version(&mut out, effective_pdf_version(&src));

        let mut source_fonts = fonts.for_source(&src);
        let plan = prepare_merge_source_import(
            &src,
            source_pages,
            op,
            input_index,
            None,
            |source_id, object| source_fonts.allocate(source_id, object, || Ok(out.new_object_id())),
            |key, value| {
                if let Some(budget) = &mut budget {
                    budget.charge_bytes(dictionary_entry_bytes(key, value), input_index, op)?;
                }
                Ok(())
            },
        )?;
        let imported = emit_merge_source(src, plan, op, |new_id, object| {
            out.objects.insert(new_id, object);
            Ok(())
        })?;
        if let Some(budget) = &mut budget {
            budget.imported_objects += imported.objects;
            budget.remapped_references += imported.references;
        }
        pages_by_input.push(imported.page_ids);
    }

    let page_ids: Vec<_> = if interleaved {
        let page_counts = || pages_by_input.iter().map(Vec::len);
        let mut ordered = Vec::with_capacity(page_counts().sum());
        ordered.extend(page_indices_in_order(page_counts(), true)
            .map(|(input, page)| pages_by_input[input][page]));
        ordered
    } else {
        pages_by_input.into_iter().flatten().collect()
    };

    let pages_id = out.new_object_id();
    write_flat_page_tree(&mut out, &page_ids, pages_id);

    deduplicate_image_xobjects(&mut out);
    out.prune_objects();
    out.max_id = out.objects.keys().map(|(id, _)| *id).max().unwrap_or(0);
    validate_merge_output(&out, op)?;
    // Validate before allocating an ID so it cannot hide a dangling source reference.
    standard_font_service::share_uniform_font_resources(&mut out, &page_ids);
    Ok(out)
}

/// Visit every page once, in source order or round robin over nonempty sources.
pub(crate) fn page_indices_in_order(
    page_counts: impl IntoIterator<Item = usize>,
    interleaved: bool,
) -> impl Iterator<Item = (usize, usize)> {
    let mut remaining: VecDeque<_> = page_counts.into_iter().enumerate()
        .filter(|&(_, count)| count != 0)
        .map(|(source, count)| (source, 0, count))
        .collect();
    std::iter::from_fn(move || {
        let (source, page, count) = remaining.pop_front()?;
        let next = page + 1;
        if next < count {
            let item = (source, next, count);
            if interleaved { remaining.push_back(item); } else { remaining.push_front(item); }
        }
        Some((source, page))
    })
}

fn write_flat_page_tree(out: &mut Document, page_ids: &[ObjectId], pages_id: ObjectId) {
    for page_id in page_ids {
        if let Some(Object::Dictionary(dictionary)) = out.objects.get_mut(page_id) {
            dictionary.set("Parent", Object::Reference(pages_id));
        }
    }
    let count = page_ids.len() as i64;
    out.objects.insert(pages_id, Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Pages".to_vec())),
        ("Kids", Object::Array(page_ids.iter().copied().map(Object::Reference).collect())),
        ("Count", Object::Integer(count)),
    ])));
    let catalog_id = out.new_object_id();
    out.objects.insert(catalog_id, Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    out.trailer.set("Root", Object::Reference(catalog_id));
}

/// Select, reorder and quarter-turn pages while parsing each source once.
/// Repeated selections become distinct page dictionaries sharing the
/// imported content/resources. Document-level catalog features outside the
/// page tree are rejected instead of being silently dropped.
pub fn arrange_pages<T: AsRef<[u8]>>(
    inputs: &[T],
    selections: &[PageSelection],
    merge_limits: BulkMergeLimits,
    discard_tagged_structure: bool,
    op: &str,
) -> Result<Vec<u8>, YamPdfError> {
    arrange_pages_in_order(inputs, selections, merge_limits, discard_tagged_structure, false, op)
}

pub fn arrange_pages_in_order<T: AsRef<[u8]>>(
    inputs: &[T],
    selections: &[PageSelection],
    merge_limits: BulkMergeLimits,
    discard_tagged_structure: bool,
    interleaved: bool,
    op: &str,
) -> Result<Vec<u8>, YamPdfError> {
    let limits = page_arrangement_limits();
    if inputs.is_empty() || inputs.len() > limits.inputs {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "arrangePages requires 1 to {} inputs", limits.inputs
        )));
    }
    if selections.is_empty() || selections.len() > limits.selections {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "arrangePages requires 1 to {} selections", limits.selections
        )));
    }
    for (selection_index, selection) in selections.iter().enumerate() {
        if selection.source_index >= inputs.len() || selection.from == 0
            || selection.to.is_some_and(|to| to < selection.from)
            || !matches!(selection.rotation_degrees, 0 | 90 | 180 | 270)
        {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "selections[{selection_index}] has an invalid source, range, or rotation"
            )));
        }
    }
    let used_sources: std::collections::BTreeSet<usize> = selections.iter()
        .map(|selection| selection.source_index).collect();
    if let Some(unused) = (0..inputs.len()).find(|index| !used_sources.contains(index)) {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "inputs[{unused}] is not referenced by any selection"
        )));
    }

    // Keep source bytes bounded, then parse only one source at a time. The
    // prepared documents retain selected reachable objects, not whole inputs.
    let mut total_input_bytes = 0usize;
    let mut total_source_pages = 0usize;
    let mut total_staged_objects = 0usize;
    let mut total_staged_graph_bytes = 0usize;
    let mut output_page_count = 0usize;
    let mut selection_pages: Vec<Vec<(usize, u16)>> = vec![Vec::new(); selections.len()];
    let mut prepared_sources = Vec::with_capacity(inputs.len());
    let max_output_pages = merge_limits.max_pages.min(inline_pdf_limits().0.pages);

    for (source_index, bytes) in inputs.iter().enumerate() {
        let source_bytes = bytes.as_ref();
        if source_bytes.len() as u64 > merge_limits.max_input_file_bytes {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "input {source_index} exceeds the {}-byte file limit", merge_limits.max_input_file_bytes
            )));
        }
        total_input_bytes = total_input_bytes.checked_add(source_bytes.len()).ok_or_else(|| {
            YamPdfError::new(INVALID_INPUT, op, "arrangePages input byte count overflow")
        })?;
        if total_input_bytes > inline_pdf_limits().0.aggregate_decoded_bytes {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "arrangePages inputs exceed the {}-byte aggregate decoded PDF limit",
                inline_pdf_limits().0.aggregate_decoded_bytes
            )));
        }

        let document = load_merge_source(source_bytes, op, source_index, merge_limits.max_decompressed_stream_bytes)?;
        validate_merge_source(&document, op, source_index)?;
        validate_arrangement_catalog(&document, op, source_index, discard_tagged_structure)?;
        if document.objects.len() > merge_limits.max_objects {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "input {source_index} exceeds the {}-object source limit", merge_limits.max_objects
            )));
        }
        let mut source_budget = MergeGraphBudget::default();
        let page_ids = source_budget.source_pages(&document, source_index, op, inline_pdf_limits().0)?;
        let source_graph_bytes = estimated_document_graph_bytes(&document, page_ids.len());
        if source_graph_bytes > merge_limits.max_source_graph_bytes {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "input {source_index} parsed source graph estimate {source_graph_bytes} exceeds configured limit {}",
                merge_limits.max_source_graph_bytes
            )));
        }
        total_source_pages = total_source_pages.checked_add(page_ids.len()).ok_or_else(|| {
            YamPdfError::new(INVALID_INPUT, op, "source page count overflow")
        })?;
        if total_source_pages > inline_pdf_limits().0.pages.min(merge_limits.max_pages) {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "arrangePages source page count exceeds {}", inline_pdf_limits().0.pages.min(merge_limits.max_pages)
            )));
        }
        let page_positions: BTreeMap<ObjectId, usize> = page_ids.iter()
            .enumerate().map(|(index, id)| (*id, index)).collect();
        let mut selected_page_set = std::collections::BTreeSet::new();

        for (selection_index, selection) in selections.iter().enumerate()
            .filter(|(_, selection)| selection.source_index == source_index)
        {
            let last = page_ids.len();
            let (from, to) = normalize_page_range(selection.from, selection.to, last).ok_or_else(|| {
                YamPdfError::new(INVALID_INPUT, op, format!(
                    "selections[{selection_index}] range must be within 1..={last}"
                ))
            })?;
            let mut selected: Vec<usize> = (from..=to).filter(|page_number| match selection.parity {
                PageParity::All => true,
                PageParity::Odd => page_number % 2 == 1,
                PageParity::Even => page_number % 2 == 0,
            }).collect();
            if selected.is_empty() {
                return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                    "selections[{selection_index}] selects no pages"
                )));
            }
            if selection.reverse { selected.reverse(); }
            output_page_count = output_page_count.checked_add(selected.len()).ok_or_else(|| {
                YamPdfError::new(INVALID_INPUT, op, "arranged page count overflow")
            })?;
            if output_page_count > max_output_pages {
                return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                    "arrangePages output exceeds {max_output_pages} pages"
                )));
            }
            for page_number in selected {
                let page_id = page_ids[page_number - 1];
                let source_page = document.get_object(page_id).and_then(Object::as_dict).map_err(|_| YamPdfError::new(
                    PDF_INVALID, op, format!("input {source_index} page {page_number} is not a dictionary"),
                ))?;
                if source_page.get(b"Annots").is_ok() || source_page.get(b"AA").is_ok() {
                    return Err(YamPdfError::new(
                        "UNSUPPORTED_CAPABILITY", op,
                        format!("input {source_index} page {page_number} has annotations or page actions that arrangePages does not preserve"),
                    ));
                }
                if inherited_box(&document, page_id, b"MediaBox").is_none() {
                    return Err(YamPdfError::new(PDF_INVALID, op, format!(
                        "input {source_index} page {page_number} has no valid effective MediaBox"
                    )));
                }
                let inherited_rotation = match inherited_value(&document, page_id, b"Rotate") {
                    None => 0.0,
                    Some(value) => document.dereference(value).map_err(|_| YamPdfError::new(
                        PDF_INVALID, op, format!("input {source_index} page {page_number} has invalid inherited rotation"),
                    ))?.1.as_float_f64().map_err(|_| YamPdfError::new(
                        PDF_INVALID, op, format!("input {source_index} page {page_number} has invalid inherited rotation"),
                    ))?,
                };
                if !inherited_rotation.is_finite() || inherited_rotation.fract() != 0.0
                    || inherited_rotation.rem_euclid(90.0) != 0.0
                {
                    return Err(YamPdfError::new(PDF_INVALID, op, format!(
                        "input {source_index} page {page_number} has unsupported inherited rotation"
                    )));
                }
                selection_pages[selection_index].push((page_number - 1, selection.rotation_degrees));
                selected_page_set.insert(page_id);
            }
        }

        let selected_page_ids: Vec<ObjectId> = page_ids.iter()
            .filter(|page_id| selected_page_set.contains(page_id)).copied().collect();
        let selected_ids = bulk_merge_service::reachable_page_ids(&document, &selected_page_ids, |_| true, source_index, op)?;
        total_staged_objects = total_staged_objects.checked_add(selected_ids.len()).ok_or_else(|| {
            YamPdfError::new(INVALID_INPUT, op, "selected object count overflow")
        })?;
        if total_staged_objects.checked_add(output_page_count + 2)
            .is_none_or(|count| count > merge_limits.max_objects)
        {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "selected page graph exceeds the {}-object output limit", merge_limits.max_objects
            )));
        }

        let staged = stage_arrangement_source(
            document, &selected_ids, &selected_page_ids, &mut total_staged_graph_bytes,
            merge_limits.max_source_graph_bytes, source_index, op,
        )?;
        prepared_sources.push(PreparedArrangementSource {
            document: staged,
            page_ids,
            selected_page_ids,
            page_positions,
            input_index: source_index,
        });
    }

    // Every source/range is now validated. Build the final output from the
    // bounded selected closures, then emit pages in the original selection order.
    let mut out = Document::with_version("1.0");
    let mut source_page_maps = Vec::with_capacity(prepared_sources.len());
    for source in prepared_sources {
        preserve_pdf_version(&mut out, &source.document.version);
        let plan = prepare_merge_source_import(
            &source.document,
            source.selected_page_ids.clone(),
            op,
            source.input_index,
            None,
            |_, _| Ok((out.new_object_id(), false)),
            |_, _| Ok(()),
        )?;
        let imported = emit_merge_source(source.document, plan, op, |new_id, object| {
            out.objects.insert(new_id, object);
            Ok(())
        })?;
        let mut imported_by_index = vec![None; source.page_ids.len()];
        for (source_page_id, output_page_id) in source.selected_page_ids.iter().copied().zip(imported.page_ids) {
            imported_by_index[source.page_positions[&source_page_id]] = Some(output_page_id);
        }
        source_page_maps.push(imported_by_index);
    }

    let pages_id = out.new_object_id();
    let mut output_page_ids = Vec::with_capacity(output_page_count);
    for (selection_index, offset) in page_indices_in_order(selection_pages.iter().map(Vec::len), interleaved) {
        let selection = &selections[selection_index];
        let (page_index, rotation_delta) = selection_pages[selection_index][offset];
        let source_page_id = source_page_maps[selection.source_index][page_index].ok_or_else(|| YamPdfError::new(
            PDF_INVALID, op, "selected source page was not imported",
        ))?;
        let mut page = out.objects.get(&source_page_id)
            .and_then(|object| object.as_dict().ok()).ok_or_else(|| YamPdfError::new(
                PDF_INVALID, op, "imported page is not a dictionary",
            ))?.clone();
        let inherited_rotation = page.get(b"Rotate").ok()
            .map(Object::as_float_f64)
            .transpose()
            .map_err(|_| YamPdfError::new(PDF_INVALID, op, "imported page has invalid rotation"))?
            .unwrap_or(0.0)
            .rem_euclid(360.0) as i64;
        page.set("Rotate", Object::Integer((inherited_rotation + i64::from(rotation_delta)).rem_euclid(360)));
        if discard_tagged_structure { page.remove(b"StructParents"); }
        let output_page_id = out.new_object_id();
        out.objects.insert(output_page_id, Object::Dictionary(page));
        output_page_ids.push(output_page_id);
    }
    write_flat_page_tree(&mut out, &output_page_ids, pages_id);
    if out.objects.len() > merge_limits.max_objects {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "arrangePages output exceeds the {}-object limit", merge_limits.max_objects
        )));
    }
    let output_graph_bytes = estimated_document_graph_bytes(&out, output_page_ids.len());
    if output_graph_bytes > merge_limits.max_source_graph_bytes {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "arrangePages output graph estimate {output_graph_bytes} exceeds configured limit {}",
            merge_limits.max_source_graph_bytes
        )));
    }
    deduplicate_image_xobjects(&mut out);
    out.prune_objects();
    out.max_id = out.objects.keys().map(|(id, _)| *id).max().unwrap_or(0);
    validate_merge_output(&out, op)?;
    let mut buffer = Vec::new();
    out.save_to(&mut buffer).map_err(|error| YamPdfError::new(IO_ERROR, op, format!(
        "arrangePages save: {error}"
    )))?;
    if buffer.len() as u64 > merge_limits.max_output_bytes {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "arrangePages output exceeds the {}-byte limit", merge_limits.max_output_bytes
        )));
    }
    Ok(buffer)
}

/// Charge the selected closure and inherited entries while they are still
/// borrowed. Moving the object map preserves the original stream allocations.
fn stage_arrangement_source(
    document: Document,
    selected: &std::collections::BTreeSet<ObjectId>,
    pages: &[ObjectId],
    retained: &mut usize,
    limit: usize,
    source_index: usize,
    op: &str,
) -> Result<Document, YamPdfError> {
    let mut total = *retained;
    let mut charge = |bytes| {
        total = total.checked_add(bytes)
            .ok_or_else(|| YamPdfError::new(INVALID_INPUT, op, "selected graph estimate overflow"))?;
        if total > limit {
            return Err(YamPdfError::new(INVALID_INPUT, op, format!(
                "selected staged graph estimate {total} exceeds configured limit {limit}"
            )));
        }
        Ok(())
    };
    charge(graph_overhead_bytes(pages.len()))?;
    for id in selected {
        let object = document.objects.get(id).ok_or_else(|| YamPdfError::new(
            PDF_INVALID, op, format!("input {source_index} selected missing object {id:?}"),
        ))?;
        charge(indexed_object_bytes(object))?;
    }

    let mut patches = Vec::new();
    for &id in pages {
        let page = document.get_dictionary(id)
            .map_err(|_| YamPdfError::new(PDF_INVALID, op, "selected page is not a dictionary"))?;
        for key in MERGE_INHERITED_PAGE_KEYS {
            let present = page.has(key);
            if present && key != b"Rotate" { continue; }
            let Some(mut value) = inherited_value(&document, id, key) else { continue };
            if key == b"Rotate" {
                // Both the existing reference and its numeric replacement cost one node.
                value = document.dereference(value).map_err(|_| YamPdfError::new(
                    PDF_INVALID, op, "selected page has invalid inherited rotation",
                ))?.1;
            }
            if !present { charge(dictionary_entry_bytes(key, value))?; }
            patches.push((id, key, value));
        }
    }

    let mut staged = Document::with_version(effective_pdf_version(&document));
    let owned: Vec<_> = patches.into_iter().map(|(id, key, value)| (id, key, value.clone())).collect();
    staged.objects = document.objects;
    staged.objects.retain(|id, _| selected.contains(id));
    for (id, key, value) in owned {
        staged.get_dictionary_mut(id)
            .map_err(|_| YamPdfError::new(PDF_INVALID, op, "selected page is not a dictionary"))?
            .set(key, value);
    }
    staged.max_id = staged.objects.keys().map(|(id, _)| *id).max().unwrap_or(0);
    *retained = total;
    Ok(staged)
}

fn validate_arrangement_catalog(
    document: &Document,
    operation: &str,
    input_index: usize,
    discard_tagged_structure: bool,
) -> Result<(), YamPdfError> {
    let catalog = document.catalog().map_err(|error| YamPdfError::new(
        PDF_INVALID, operation, format!("input {input_index} has an invalid catalog: {error}"),
    ))?;
    // Tagged structure is accepted only with the explicit discard option.
    // Forms, outlines, named destinations, signatures, and other catalog data
    // remain unsupported because this page-only operation does not preserve them.
    if let Some((key, _)) = catalog.iter().find(|(key, _)| {
        !matches!(key.as_slice(), b"Type" | b"Pages" | b"Version")
            && !(discard_tagged_structure && matches!(key.as_slice(), b"Lang" | b"MarkInfo" | b"StructTreeRoot"))
    }) {
        return Err(YamPdfError::new(
            "UNSUPPORTED_CAPABILITY",
            operation,
            format!("input {input_index} uses unsupported document-level catalog feature /{}", String::from_utf8_lossy(key)),
        ));
    }
    Ok(())
}

const MAX_PACKING_WEIGHT: usize = 4 * 1024 * 1024;

fn packing_index_weight(document: &Document) -> usize {
    document.objects.len().saturating_mul(MergeGraphBudget::OBJECT_INDEX_BYTES)
}

// The buffered page writer already uses a PDF 1.5+ cross-reference stream. Pack
// repeated page dictionaries only when the extra serialization scratch is
// bounded. Stream payloads are passed through, never recompressed here.
fn can_pack_page_objects(document: &Document) -> bool {
    const MIN_PAGES: usize = 8;
    if document.page_iter().nth(MIN_PAGES - 1).is_none() {
        return false;
    }
    // The writer also indexes direct objects, including streams.
    let mut weight = packing_index_weight(document);
    if weight > MAX_PACKING_WEIGHT {
        return false;
    }
    for object in document.objects.values() {
        match object {
            Object::Stream(stream) => {
                if matches!(stream.dict.get(b"Length"), Ok(Object::Reference(_)))
                    || stream.dict.has_type(b"ObjStm") || stream.dict.has_type(b"XRef")
                {
                    return false;
                }
            }
            Object::Dictionary(_) => {
                weight = weight.saturating_add(estimated_object_bytes(object));
                if weight > MAX_PACKING_WEIGHT {
                    return false;
                }
            }
            // Keep indirect scalars (including stream lengths) and arrays standalone.
            _ => return false,
        }
    }
    true
}

fn save_page_document(mut document: Document, op: &str) -> Result<Vec<u8>, YamPdfError> {
    let mut buffer = Vec::new();
    if can_pack_page_objects(&document) {
        document.save_modern(&mut buffer)
    } else {
        document.save_to(&mut buffer)
    }.map_err(|error| {
        YamPdfError::new(IO_ERROR, op, format!("{op} save: {error}"))
    })?;
    Ok(buffer)
}

pub(super) fn preserve_pdf_version(out: &mut Document, source_version: &str) {
    let current = pdf_version_key(&out.version).unwrap_or_default();
    let source = pdf_version_key(source_version).unwrap_or_default();
    if source > current {
        out.version = source_version.to_string();
    }
}

pub(super) fn effective_pdf_version(document: &Document) -> &str {
    let header = document.version.as_str();
    let catalog_name = document.catalog()
        .and_then(|catalog| catalog.get_deref(b"Version", document))
        .and_then(Object::as_name)
        .ok();
    // ISO 32000 Catalog /Version is a Name and can only raise the header.
    // Accept the defined version names without repairing arbitrary objects.
    catalog_name
        .filter(|name| matches!(*name, [b'1', b'.', b'0'..=b'7'] | b"2.0"))
        .and_then(|name| std::str::from_utf8(name).ok())
        .filter(|version| pdf_version_key(version) > pdf_version_key(header))
        .unwrap_or(header)
}

fn pdf_version_key(version: &str) -> Option<(u32, u32)> {
    let (major, minor) = version.split_once('.')?;
    Some((major.parse().ok()?, minor.parse().ok()?))
}

fn validate_merge_source(
    document: &Document,
    operation: &str,
    input_index: usize,
) -> Result<(), YamPdfError> {
    if let Some((owner, missing)) = first_dangling_reference(document) {
        let owner = owner
            .map(|id| format!("object {id:?}"))
            .unwrap_or_else(|| "the trailer".to_string());
        return Err(YamPdfError::new(
            PDF_INVALID,
            operation,
            format!(
                "input {input_index} damaged PDF: {owner} references missing object {missing:?}"
            ),
        ));
    }
    let catalog = document.catalog().map_err(|error| {
        YamPdfError::new(
            PDF_INVALID,
            operation,
            format!("input {input_index} damaged PDF: missing or invalid catalog: {error}"),
        )
    })?;
    let pages_id = catalog
        .get(b"Pages")
        .and_then(Object::as_reference)
        .map_err(|error| {
            YamPdfError::new(
                PDF_INVALID,
                operation,
                format!("input {input_index} damaged PDF: missing or invalid page tree: {error}"),
            )
        })?;
    let pages = document.get_object(pages_id).and_then(Object::as_dict).map_err(|error| {
        YamPdfError::new(
            PDF_INVALID,
            operation,
            format!("input {input_index} damaged PDF: missing or invalid page tree: {error}"),
        )
    })?;
    pages.get(b"Kids").and_then(Object::as_array).map_err(|error| {
        YamPdfError::new(
            PDF_INVALID,
            operation,
            format!("input {input_index} damaged PDF: missing or invalid page-tree kids: {error}"),
        )
    })?;
    Ok(())
}

fn validate_merge_output(document: &Document, operation: &str) -> Result<(), YamPdfError> {
    if let Some((owner, missing)) = first_dangling_reference(document) {
        let owner = owner
            .map(|id| format!("object {id:?}"))
            .unwrap_or_else(|| "the trailer".to_string());
        return Err(YamPdfError::new(
            PDF_INVALID,
            operation,
            format!("merge output {owner} references missing object {missing:?}"),
        ));
    }
    Ok(())
}

fn first_dangling_reference(document: &Document) -> Option<(Option<ObjectId>, ObjectId)> {
    for (owner, object) in &document.objects {
        if let Some(missing) = missing_reference(object, document) {
            return Some((Some(*owner), missing));
        }
    }
    for (_, object) in document.trailer.iter() {
        if let Some(missing) = missing_reference(object, document) {
            return Some((None, missing));
        }
    }
    None
}

fn missing_reference(object: &Object, document: &Document) -> Option<ObjectId> {
    match object {
        Object::Reference(id) => (!document.objects.contains_key(id)).then_some(*id),
        Object::Array(values) => values
            .iter()
            .find_map(|value| missing_reference(value, document)),
        Object::Dictionary(dictionary) => dictionary
            .iter()
            .find_map(|(_, value)| missing_reference(value, document)),
        Object::Stream(stream) => stream
            .dict
            .iter()
            .find_map(|(_, value)| missing_reference(value, document)),
        _ => None,
    }
}

enum BufferedRepeatAnnotation {
    Link(LinkTemplate),
    Shared(Object),
}

/// Repeat a document `count` times.
///
/// The merge copies EVERY object of EVERY input, so repeating a document N
/// times copies its body N times: a 700 KB document repeated 1000 times
/// writes a 700 MB PDF whose body is a thousand times bigger than it needs
/// to be. The repeated document does not need that: the BODY is imported
/// ONCE and every page points at it, so the output grows with the page count
/// (a page dictionary each) and not with the body.
///
/// The pages are NEW page dictionaries, not the same page object repeated:
/// a page that appears twice in the page tree is unusual and some readers
/// dislike it, while distinct page dictionaries that point at the same body
/// are the ordinary PDF shape.
pub fn repeat(bytes: &[u8], count: usize, op: &str) -> Result<Vec<u8>, YamPdfError> {
    if count == 0 {
        return Err(YamPdfError::new(INVALID_INPUT, op, "repeat requires a count of at least 1"));
    }
    let src = load(bytes, op)?;
    if src.is_encrypted() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the source is encrypted; decrypt first"));
    }
    let source_pages: Vec<_> = src.page_iter().collect();
    let total = source_pages.len().saturating_mul(count);
    if source_pages.is_empty() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the document has no page to repeat"));
    }
    if total > MAX_REPEAT_PAGES {
        return Err(YamPdfError::new(INVALID_INPUT, op, format!(
            "the repeat asks for too many pages: {} pages repeated {count} times is {total} pages (the maximum is {MAX_REPEAT_PAGES})",
            source_pages.len()
        )));
    }
    let source_slots: BTreeMap<_, _> = source_pages.iter().copied().enumerate()
        .map(|(slot, id)| (id, slot)).collect();
    if source_slots.len() != source_pages.len() {
        return Err(YamPdfError::new(PDF_INVALID, op, "the source page tree refers to a page more than once"));
    }
    let mut out = Document::with_version("1.5");
    preserve_pdf_version(&mut out, effective_pdf_version(&src));

    // 1. copy every object of the source ONCE, recording the mapping
    let mut mapping: BTreeMap<ObjectId, ObjectId> = BTreeMap::new();
    for (old_id, obj) in &src.objects {
        let new_id = out.new_object_id();
        mapping.insert(*old_id, new_id);
        out.objects.insert(new_id, obj.clone());
    }
    // 2. remap the references inside the copied objects
    for new_id in mapping.values() {
        if let Some(obj) = out.objects.get_mut(new_id) {
            remap(obj, &mapping);
        }
    }

    // 3. the pages: the source's page dictionaries, materialized ONCE as
    //    templates and then copied per repetition. Only the dictionary is
    //    new; the content streams, the fonts and the images are shared by
    //    every page.
    //
    //    The templates are prepared BEFORE the repetitions, so the repeated
    //    document reads the source's page sequence ONCE PER REPETITION: a
    //    three-page document repeated twice is A B C A B C, and not
    //    A A A B B B.
    let pages_id = out.new_object_id();
    let mut destinations = LinkDestinations::new(&src, &source_slots, op, &|| Ok(()));
    let mut templates = Vec::with_capacity(source_pages.len());
    let mut link_bytes = 0usize;
    for old_page_id in source_pages {
        let new_page_id = mapping.get(&old_page_id)
            .ok_or_else(|| YamPdfError::new(PDF_INVALID, op, "missing source page"))?;
        let Some(Object::Dictionary(page)) = out.objects.get(new_page_id) else {
            return Err(YamPdfError::new(PDF_INVALID, op, "invalid source page dictionary"));
        };
        let mut template = page.clone();
        let source_page = src.get_object(old_page_id).and_then(Object::as_dict)
            .map_err(|_| YamPdfError::new(PDF_INVALID, op, "invalid source page dictionary"))?;
        let mut annotations = Vec::new();
        if let Some(items) = source_page.get(b"Annots").ok()
            .and_then(|value| resolve_link_object(&src, value, op).ok())
            .and_then(|value| value.as_array().ok())
        {
            for item in items {
                let dictionary = resolve_link_object(&src, item, op).ok()
                    .and_then(|value| value.as_dict().ok());
                if let Some(dictionary) = dictionary.filter(|annotation| {
                    annotation.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Link")
                }) {
                    let mut link = destinations.prepare(dictionary, false)?;
                    let destination_bytes = link.destination_bytes();
                    let mut remapped = Object::Dictionary(link.dictionary);
                    remap(&mut remapped, &mapping);
                    link_bytes = link_bytes.saturating_add(estimated_object_bytes(&remapped))
                        .saturating_add(destination_bytes);
                    if link_bytes.saturating_mul(count) > inline_pdf_limits().0.estimated_graph_bytes {
                        return Err(YamPdfError::new(INVALID_INPUT, op, "repeat link annotations exceed the buffered graph limit"));
                    }
                    let Object::Dictionary(dictionary) = remapped else {
                        unreachable!("remapped annotation remains a dictionary");
                    };
                    link.dictionary = dictionary;
                    annotations.push(BufferedRepeatAnnotation::Link(link));
                } else {
                    let mut shared = item.clone();
                    remap(&mut shared, &mapping);
                    annotations.push(BufferedRepeatAnnotation::Shared(shared));
                }
            }
        }
        if annotations.iter().any(|annotation| matches!(annotation, BufferedRepeatAnnotation::Link(_))) {
            template.remove(b"Annots");
        } else {
            annotations.clear();
        }
        for key in MERGE_INHERITED_PAGE_KEYS {
            if template.get(key).is_err() {
                if let Some(value) = inherited_value(&src, old_page_id, key) {
                    let mut value = value.clone();
                    remap(&mut value, &mapping);
                    template.set(key, value);
                }
            }
        }
        if template.get(b"MediaBox").is_err() {
            return Err(YamPdfError::new(PDF_INVALID, op, "a source page has no MediaBox"));
        }
        templates.push((template, annotations));
    }

    let mut page_ids = Vec::with_capacity(total);
    for _ in 0..total {
        page_ids.push(out.new_object_id());
    }
    for copy in page_ids.chunks_exact(templates.len()) {
        for ((template, annotations), id) in templates.iter().zip(copy.iter().copied()) {
            let mut page = template.clone();
            page.set("Parent", Object::Reference(pages_id));
            if !annotations.is_empty() {
                let annotations = annotations.iter().map(|annotation| match annotation {
                    BufferedRepeatAnnotation::Link(link) => {
                        Object::Reference(out.add_object(link.copy_for_page(id, |slot| copy[slot])))
                    }
                    BufferedRepeatAnnotation::Shared(shared) => shared.clone(),
                }).collect();
                page.set("Annots", Object::Array(annotations));
            }
            out.objects.insert(id, Object::Dictionary(page));
        }
    }

    // 4. the fresh flat page tree
    let total = page_ids.len() as i64;
    out.objects.insert(pages_id, Object::Dictionary(lopdf::Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Pages".to_vec())),
        ("Kids", Object::Array(page_ids.into_iter().map(Object::Reference).collect())),
        ("Count", Object::Integer(total)),
    ])));
    let catalog_id = out.new_object_id();
    out.objects.insert(catalog_id, Object::Dictionary(lopdf::Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    out.trailer.set("Root", Object::Reference(catalog_id));
    out.max_id = out.objects.keys().map(|(id, _)| *id).max().unwrap_or(0) + 1;

    let images = deduplicate_image_xobjects(&mut out);

    // Drop the copied source tree and stale cross-reference streams before
    // choosing a writer. Keep the existing path for very large repeats.
    if images.deduplicated_images == 0 && packing_index_weight(&out) <= MAX_PACKING_WEIGHT {
        out.prune_objects();
    }
    save_page_document(out, op)
}

/// Split by explicit 1-based ranges (e.g. '1-3', '4', '5-'); returns PDFs.
///
/// Each PDF gets a fresh page tree and catalog. Only page-reachable
/// resources and annotations are carried over. Document-level metadata,
/// attachments, named destinations, and interactive form configuration are
/// omitted; references into excluded pages are cleared.
pub fn split(bytes: &[u8], ranges: &[String], op: &str) -> Result<Vec<Vec<u8>>, YamPdfError> {
    if ranges.is_empty() {
        return Err(YamPdfError::new(INVALID_INPUT, op, "split requires at least one range"));
    }
    let source = load(bytes, op)?;
    if source.is_encrypted() {
        return Err(YamPdfError::new(PDF_INVALID, op, "input is encrypted; decrypt first"));
    }
    let page_ids: Vec<_> = source.get_pages().into_values().collect();
    let page_count = page_ids.len();
    let mut parsed: Vec<(usize, usize)> = Vec::new();
    for r in ranges {
        let (from, to) = if let Some(rest) = r.strip_suffix('-') {
            let a: usize = rest.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            (a, None)
        } else if let Some((a, b)) = r.split_once('-') {
            let a: usize = a.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            let b: usize = b.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            (a, Some(b))
        } else {
            let a: usize = r.parse().map_err(|_| YamPdfError::new(INVALID_INPUT, op, format!("bad 1-based range: {r}")))?;
            (a, Some(a))
        };
        let (from, to) = normalize_page_range(from, to, page_count).ok_or_else(|| {
            YamPdfError::new(INVALID_INPUT, op, format!("range out of bounds: {r} (pages={page_count})"))
        })?;
        parsed.push((from, to));
    }
    let source_structure: HashSet<_> = source.objects.iter()
        .filter(|(_, object)| object.as_dict().is_ok_and(|dict| {
            dict.has_type(b"Pages") || dict.has_type(b"Catalog") || dict.has_type(b"Page")
        }))
        .map(|(id, _)| *id)
        .chain(page_ids.iter().copied())
        .collect();

    if source.max_id > u32::MAX - 2 {
        return Err(YamPdfError::new(PDF_INVALID, op, "no object IDs available for split page tree"));
    }

    let source_version = effective_pdf_version(&source);
    parsed.into_iter().map(|(from, to)| {
        let pages = &page_ids[from - 1..to];
        let selected_pages: HashSet<_> = pages.iter().copied().collect();
        let include = |id| selected_pages.contains(&id) || !source_structure.contains(&id);
        let reachable = bulk_merge_service::reachable_page_ids(&source, pages, include, 0, op)?;
        let mut output = Document::with_version(source_version);
        output.max_id = source.max_id;
        output.objects.extend(reachable.into_iter().map(|id| (id, source.objects[&id].clone())));
        for id in pages {
            let page = output.objects.get_mut(id).and_then(|object| object.as_dict_mut().ok())
                .ok_or_else(|| YamPdfError::new(PDF_INVALID, op, "selected page is not a dictionary"))?;
            for key in MERGE_INHERITED_PAGE_KEYS {
                if page.get(key).is_err() {
                    if let Some(value) = inherited_value(&source, *id, key) {
                        page.set(key, value.clone());
                    }
                }
            }
        }
        let pages_id = output.new_object_id();
        write_flat_page_tree(&mut output, pages, pages_id);
        let unavailable_destination = |destination: &Object| {
            match source.dereference(destination).map(|(_, value)| value) {
                // A fresh split catalog does not carry the source's named destinations.
                Ok(Object::Name(_) | Object::String(_, _)) => true,
                Ok(Object::Array(items)) => items.first()
                    .and_then(|page| source.dereference(page).ok())
                    .and_then(|(id, _)| id)
                    .is_some_and(|id| !include(id)),
                _ => false,
            }
        };
        let unavailable_goto = |action: &Dictionary| {
            matches!(action.get(b"S").and_then(Object::as_name), Ok(b"GoTo"))
                && action.get(b"D").is_ok_and(unavailable_destination)
        };
        let unavailable_action = |action: &Object| {
            source.dereference(action).and_then(|(_, value)| value.as_dict()).is_ok_and(unavailable_goto)
        };
        let reachable: HashSet<_> = output.traverse_objects(|object| {
            if let Object::Dictionary(dictionary) = object {
                if unavailable_goto(dictionary) {
                    *object = Object::Null;
                    return;
                }
                if dictionary.get(b"Dest").is_ok_and(unavailable_destination) {
                    dictionary.remove(b"Dest");
                }
                if dictionary.get(b"A").is_ok_and(unavailable_action) {
                    dictionary.remove(b"A");
                }
            }
            if matches!(object, Object::Reference(id) if !include(*id)) {
                *object = Object::Null;
            }
        }).into_iter().collect();
        output.objects.retain(|id, _| reachable.contains(id));
        output.renumber_objects();
        let mut bytes = Vec::new();
        output.save_to(&mut bytes).map_err(|error| {
            YamPdfError::new(IO_ERROR, op, format!("split save: {error}"))
        })?;
        Ok(bytes)
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arrangement_transfers_streams_and_charges_the_exact_flattened_graph() {
        use lopdf::{dictionary, Stream};
        let mut document = Document::with_version("1.7");
        let parent = document.add_object(dictionary! {
            "Type" => "Pages", "Resources" => dictionary! { "ProcSet" => vec![Object::Name(b"PDF".to_vec())] },
            "Rotate" => 90,
        });
        let stream = document.add_object(Stream::new(Dictionary::new(), vec![7; 4096]));
        let page = document.add_object(dictionary! { "Type" => "Page", "Parent" => parent, "Contents" => stream });
        let selected = [page, stream].into_iter().collect();
        let pointer = document.objects[&stream].as_stream().unwrap().content.as_ptr();
        let mut retained = 17;
        let staged = stage_arrangement_source(document, &selected, &[page], &mut retained, usize::MAX, 0, "arrangePages").unwrap();
        assert_eq!(staged.objects[&stream].as_stream().unwrap().content.as_ptr(), pointer);
        assert_eq!(retained, 17 + estimated_document_graph_bytes(&staged, 1));
        assert!(!staged.objects.contains_key(&parent));
        let mut prior = 17;
        let err = stage_arrangement_source(staged.clone(), &selected, &[page], &mut prior, retained - 1, 1, "arrangePages").unwrap_err();
        assert_eq!(err.code, INVALID_INPUT);
        assert_eq!(prior, 17);
        stage_arrangement_source(staged, &selected, &[page], &mut prior, retained, 1, "arrangePages").unwrap();
        assert_eq!(prior, retained);
    }

    fn duplicate_image_pdf() -> Vec<u8> {
        use lopdf::{dictionary, Stream};

        let mut document = Document::with_version("1.7");
        let pages_id = document.new_object_id();
        let page_id = document.new_object_id();
        let first_image_id = document.new_object_id();
        let second_image_id = document.new_object_id();
        let content_id = document.new_object_id();
        let catalog_id = document.new_object_id();
        let image_dict = dictionary! {
            "Type" => "XObject", "Subtype" => "Image", "Width" => 256, "Height" => 192,
            "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8,
        };
        let mut pixels = Vec::with_capacity(256 * 192 * 3);
        for y in 0..192 {
            for x in 0..256 {
                pixels.extend_from_slice(&[x as u8, y as u8, ((x + y) / 2) as u8]);
            }
        }
        let mut first = Stream::new(image_dict.clone(), pixels.clone());
        let mut second = Stream::new(image_dict, pixels);
        first.compress().unwrap();
        second.compress().unwrap();
        document.objects.insert(first_image_id, Object::Stream(first));
        document.objects.insert(second_image_id, Object::Stream(second));
        document.objects.insert(content_id, Stream::new(Dictionary::new(), b"q 100 0 0 100 0 0 cm /A Do /B Do Q\n".to_vec()).into());
        document.objects.insert(page_id, dictionary! {
            "Type" => "Page", "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
            "Resources" => dictionary! { "XObject" => dictionary! {
                "A" => Object::Reference(first_image_id), "B" => Object::Reference(second_image_id),
            }},
            "Contents" => content_id,
        }.into());
        document.objects.insert(pages_id, dictionary! {
            "Type" => "Pages", "Kids" => vec![Object::Reference(page_id)], "Count" => 1,
        }.into());
        document.objects.insert(catalog_id, dictionary! { "Type" => "Catalog", "Pages" => pages_id }.into());
        document.trailer.set("Root", catalog_id);
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    fn assert_expired_candidate_keeps_owned_pdf(policy: ImageOptimization) {
        let original = duplicate_image_pdf();
        let original_bytes = original.clone();
        let original_allocation = original.as_ptr();
        let mut reached_final_commit_boundary = false;
        let result = optimize_owned_rendered_pdf_with_commit_clock(
            original,
            &policy,
            "image-policy-test",
            || {
                reached_final_commit_boundary = true;
                Instant::now() + MAX_OPTIMIZER_TIME + Duration::from_nanos(1)
            },
        ).unwrap();

        assert!(reached_final_commit_boundary, "the real duplicate-image candidate passed final PDF validation");
        assert_eq!(result, original_bytes);
        assert_eq!(result.as_ptr(), original_allocation);
    }

    fn page_with_ancestor_chain(ancestor_count: usize, property_at: usize) -> (Document, ObjectId) {
        use lopdf::dictionary;

        let mut doc = Document::with_version("1.7");
        let ancestors: Vec<ObjectId> = (0..ancestor_count).map(|_| doc.new_object_id()).collect();
        let page_id = doc.new_object_id();
        let parent = ancestors.first().copied();
        let mut page = dictionary! { "Type" => "Page" };
        if let Some(parent) = parent {
            page.set("Parent", Object::Reference(parent));
        }
        doc.objects.insert(page_id, Object::Dictionary(page));

        for (index, id) in ancestors.iter().copied().enumerate() {
            let mut node = dictionary! { "Type" => "Pages" };
            if let Some(parent) = ancestors.get(index + 1) {
                node.set("Parent", Object::Reference(*parent));
            }
            if index == property_at {
                node.set(
                    "MediaBox",
                    Object::Array(vec![
                        Object::Integer(0),
                        Object::Integer(0),
                        Object::Integer(200),
                        Object::Integer(400),
                    ]),
                );
                node.set("Rotate", Object::Integer(90));
                node.set("Marker", Object::Name(b"ancestor".to_vec()));
            }
            doc.objects.insert(id, Object::Dictionary(node));
        }
        (doc, page_id)
    }

    #[test]
    fn inherited_properties_follow_valid_nested_ancestors_and_skip_invalid_values() {
        let (mut doc, page_id) = page_with_ancestor_chain(3, 2);
        let middle = match doc.get_object(page_id).unwrap().as_dict().unwrap().get(b"Parent").unwrap() {
            Object::Reference(id) => *id,
            _ => panic!("expected a parent reference"),
        };
        doc.get_dictionary_mut(middle).unwrap().set("MediaBox", Object::Name(b"invalid".to_vec()));

        assert_eq!(inherited_box(&doc, page_id, b"MediaBox"), Some((70.556, 141.111)));
        assert_eq!(inherited_number(&doc, page_id, b"Rotate"), Some(90.0));
        assert_eq!(inherited_value(&doc, page_id, b"Marker"), Some(&Object::Name(b"ancestor".to_vec())));
    }

    #[test]
    fn inspect_reports_the_same_inherited_box_rotation_and_scale_for_indirect_values() {
        let mut doc = load(&duplicate_image_pdf(), "inspect-test").unwrap();
        let page_id = doc.get_pages()[&1];
        let parent = doc.get_dictionary(page_id).unwrap().get(b"Parent").unwrap().as_reference().unwrap();
        doc.get_dictionary_mut(page_id).unwrap().remove(b"MediaBox");
        let properties: [(&str, Object); 4] = [
            ("MediaBox", vec![0.into(), 0.into(), 200.into(), 400.into()].into()),
            ("CropBox", vec![0.into(), 0.into(), 100.into(), 200.into()].into()),
            ("Rotate", 90.into()),
            ("UserUnit", 2.into()),
        ];
        for (key, value) in &properties {
            doc.get_dictionary_mut(parent).unwrap().set(*key, value.clone());
        }
        let mut indirect = doc.clone();
        for (key, value) in properties {
            let value_id = indirect.add_object(value);
            indirect.get_dictionary_mut(parent).unwrap().set(key, Object::Reference(value_id));
        }

        for document in [&mut doc, &mut indirect] {
            assert_eq!(inspect_document(document).boxes_mm, vec![(141.111, 70.556)]);
            document.get_dictionary_mut(parent).unwrap().remove(b"CropBox");
            assert_eq!(inspect_document(document).boxes_mm, vec![(282.222, 141.111)]);
        }
    }

    #[test]
    fn lossy_optimization_keeps_the_original_when_inherited_resources_cannot_be_checked() {
        let mut doc = load(&duplicate_image_pdf(), "optimization-test").unwrap();
        let page_id = doc.get_pages()[&1];
        let parent = doc.get_dictionary(page_id).unwrap().get(b"Parent").unwrap().as_reference().unwrap();
        let resources = doc.get_dictionary_mut(page_id).unwrap().remove(b"Resources").unwrap();
        doc.get_dictionary_mut(parent).unwrap().set("Resources", resources.clone());
        assert_eq!(page_resources(&doc), Some(vec![(page_id, resources)]));

        doc.get_dictionary_mut(page_id).unwrap().set("Parent", Object::Integer(0));
        assert_eq!(page_resources(&doc), None);
        let mut source = Vec::new();
        doc.save_to(&mut source).unwrap();
        let original_ptr = source.as_ptr();
        let recovered = optimize_owned_rendered_pdf(
            source,
            &ImageOptimization::Lossy { quality_percent: 98 },
            "optimization-test",
        ).unwrap();
        assert_eq!(recovered.as_ptr(), original_ptr, "an unavailable snapshot keeps the original allocation");
    }

    #[test]
    fn inherited_property_lookup_stops_at_the_finite_ancestor_bound() {
        let accepted_ancestors = MAX_PAGE_ANCESTOR_DEPTH - 1;
        let (accepted, page_id) = page_with_ancestor_chain(accepted_ancestors, accepted_ancestors - 1);
        assert_eq!(inherited_box(&accepted, page_id, b"MediaBox"), Some((70.556, 141.111)));

        assert_eq!(walk_page_ancestors_checked(&accepted, page_id, |_, _| None::<()>), Ok(None));

        let (too_deep, page_id) = page_with_ancestor_chain(MAX_PAGE_ANCESTOR_DEPTH, MAX_PAGE_ANCESTOR_DEPTH - 1);
        assert_eq!(inherited_box(&too_deep, page_id, b"MediaBox"), None);
        assert_eq!(
            walk_page_ancestors_checked(&too_deep, page_id, |_, _| None::<()>),
            Err("page tree /Parent depth exceeds the limit")
        );
    }

    #[test]
    fn lossless_image_identity_observer_visits_each_source_object_once() {
        use lopdf::{dictionary, Stream};

        let mut document = Document::with_version("1.4");
        let image = Stream::new(
            dictionary! {
                "Type" => "XObject",
                "Subtype" => "Image",
                "Width" => 1,
                "Height" => 1,
                "ColorSpace" => "DeviceGray",
                "BitsPerComponent" => 8,
            },
            vec![128],
        );
        let first = document.add_object(image.clone());
        let second = document.add_object(image);
        let mut visits = Vec::new();
        let result = deduplicate_image_xobjects_observing(&mut document, |id, _| visits.push(id));
        assert_eq!(visits, vec![first, second]);
        assert_eq!(result.deduplicated_images, 1);
    }

    #[test]
    fn disabled_policy_reuses_the_owned_pdf_buffer() {
        let input = vec![b'P', b'D', b'F'];
        let original_allocation = input.as_ptr();
        let result = optimize_owned_rendered_pdf(input, &ImageOptimization::None, "render").unwrap();
        assert_eq!(result, b"PDF");
        assert_eq!(result.as_ptr(), original_allocation);
    }

    #[test]
    fn lossless_candidate_expiring_after_final_inspection_keeps_the_original_owned_pdf() {
        assert_expired_candidate_keeps_owned_pdf(ImageOptimization::Lossless);
    }

    #[test]
    fn lossy_candidate_expiring_after_final_inspection_keeps_the_original_owned_pdf() {
        assert_expired_candidate_keeps_owned_pdf(ImageOptimization::Lossy { quality_percent: 95 });
    }

    #[test]
    fn rejects_non_pdf() {
        let e = inspect(b"hello world", "inspect").unwrap_err();
        assert_eq!(e.code, PDF_INVALID);
    }

    #[test]
    fn merge_empty_rejected() {
        let e = merge(&[], "merge").unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
    }

    #[test]
    fn inline_graph_counters_accept_the_declared_caps_and_reject_one_more() {
        let limits = inline_pdf_limits().0;
        for (field, limit) in [
            ("pages", limits.pages),
            ("objectIds", limits.object_ids),
            ("estimatedGraphBytes", limits.estimated_graph_bytes),
        ] {
            let mut used = limit - 1;
            MergeGraphBudget::charge(&mut used, 1, limit, field, 2, "merge").unwrap();
            assert_eq!(used, limit);
            let refusal = MergeGraphBudget::charge(&mut used, 1, limit, field, 3, "merge").unwrap_err();
            assert_eq!(used, limit);
            assert_eq!(refusal.code, INVALID_INPUT);
            assert!(refusal.message.contains(&format!("inputsBase64[3] exceeds {field}")));
        }
    }

    #[test]
    fn inline_graph_caps_reach_the_merge_loop_and_preserve_unbounded_callers() {
        use lopdf::dictionary;

        let mut document = Document::with_version("1.4");
        let pages = document.new_object_id();
        let page = document.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages,
            "MediaBox" => vec![0.into(), 0.into(), 200.into(), 400.into()],
        });
        document.objects.insert(pages, dictionary! {
            "Type" => "Pages",
            "Kids" => vec![Object::Reference(page)],
            "Count" => 1,
        }.into());
        let root = document.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages,
        });
        document.trailer.set("Root", root);
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        let inputs = [bytes];

        let limits = inline_pdf_limits().0;
        for (field, mut budget) in [
            ("pages", MergeGraphBudget { pages: limits.pages, ..Default::default() }),
            ("objectIds", MergeGraphBudget { object_ids: limits.object_ids, ..Default::default() }),
            ("estimatedGraphBytes", MergeGraphBudget { estimated_graph_bytes: limits.estimated_graph_bytes, ..Default::default() }),
        ] {
            let refusal = merge_document(&inputs, "merge", false, Some(&mut budget)).unwrap_err();
            assert_eq!(refusal.code, INVALID_INPUT);
            assert!(refusal.message.contains(&format!("inputsBase64[0] exceeds {field}")));
        }
        let pdf = merge_bytes(&inputs, "merge").unwrap();
        assert_eq!(inspect(&pdf, "inspect").unwrap().pages, 1);
    }

    #[test]
    fn split_empty_rejected() {
        let e = split(b"%PDF-1.4 junk", &[], "split").unwrap_err();
        assert_eq!(e.code, INVALID_INPUT);
    }
}
