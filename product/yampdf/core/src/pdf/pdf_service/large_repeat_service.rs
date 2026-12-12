//! Repeat one imported PDF into a bounded, same-directory staging file.

use super::bounded_pdf_writer_service::{BoundedPdfObjectWriter, WriterLimits, XREF_RECORD_BYTES};
use super::bulk_merge_service::{create_staging, open_staging_file, reachable_page_ids};
use super::{
    effective_pdf_version, emit_merge_source, estimated_document_graph_bytes, load_merge_source,
    prepare_merge_source_import, validate_merge_source,
};
use crate::contract::errors_constant::{
    YamPdfError, CANCELLED, INVALID_INPUT, IO_ERROR, PDF_INVALID, RESOURCE_MISSING,
    UNSUPPORTED_CAPABILITY,
};
use crate::io::save_service::publish_staged_file;
use lopdf::{Dictionary, Document, Object, ObjectId};
use std::collections::BTreeMap;
use std::fs;
use std::io::{self, BufWriter, Seek, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

const OPERATION: &str = "repeat";
const CATALOG: ObjectId = (1, 0);
const FIRST_PAGE: u32 = 2;
const TREE_FANOUT: u64 = 128;
const WRITE_BUFFER_BYTES: usize = 64 * 1024;
const MAX_SOURCE_BOX_RUNS: usize = crate::contract::job_contract::SOURCE_BOX_RUN_LIMIT;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SourceBoxRun {
    pub width_mm: f64,
    pub height_mm: f64,
    pub pages: usize,
}

fn record_source_box(
    runs: &mut Vec<SourceBoxRun>,
    complete: &mut bool,
    width_mm: f64,
    height_mm: f64,
) {
    if !*complete {
        return;
    }
    // Geometry is advisory receipt metadata. Preserve the PDF operation when
    // a legacy or malformed box cannot be represented as physical dimensions.
    if !width_mm.is_finite() || !height_mm.is_finite() || width_mm <= 0.0 || height_mm <= 0.0 {
        *complete = false;
        return;
    }
    if let Some(last) = runs.last_mut().filter(|last|
        last.width_mm == width_mm && last.height_mm == height_mm
    ) {
        last.pages += 1;
    } else if runs.len() < MAX_SOURCE_BOX_RUNS {
        runs.push(SourceBoxRun { width_mm, height_mm, pages: 1 });
    } else {
        *complete = false;
    }
}

#[derive(Clone, Copy, Debug)]
pub struct LargeRepeatLimits {
    pub max_source_bytes: usize,
    pub max_decompressed_stream_bytes: usize,
    pub max_source_graph_bytes: usize,
    pub max_pages: usize,
    pub max_objects: usize,
    pub max_output_bytes: u64,
    pub max_xref_bytes: usize,
    pub max_duration: Duration,
}

impl Default for LargeRepeatLimits {
    fn default() -> Self {
        Self {
            max_source_bytes: 64 * 1024 * 1024,
            max_decompressed_stream_bytes: 64 * 1024 * 1024,
            max_source_graph_bytes: 128 * 1024 * 1024,
            max_pages: 500_000,
            max_objects: 1_000_000,
            max_output_bytes: 512 * 1024 * 1024,
            max_xref_bytes: 16 * 1024 * 1024,
            max_duration: Duration::from_secs(600),
        }
    }
}

#[derive(Debug)]
pub struct LargeRepeatResult {
    pub path: PathBuf,
    pub pages: usize,
    pub output_bytes: u64,
    pub shared_objects: usize,
    pub page_tree_nodes: usize,
    pub annotation_objects: usize,
    pub xref_bytes: usize,
    /// Ordered runs from the source PDF. When incomplete, this is a prefix
    /// only; `pages` remains the exact publication page total.
    pub source_boxes_mm: Vec<SourceBoxRun>,
    pub source_boxes_complete: bool,
}

struct PageLevel {
    first_id: u32,
    nodes: u32,
    span: u64,
}

struct LinkDestination {
    slot: u32,
    action: bool,
    destination: Vec<Object>,
}

struct LinkTemplate {
    dictionary: Dictionary,
    destination: Option<LinkDestination>,
}

impl LinkTemplate {
    fn copy_for_page(&self, page: ObjectId, first_page_of_copy: u32) -> Result<Object, YamPdfError> {
        let mut annotation = self.dictionary.clone();
        annotation.set("P", Object::Reference(page));
        if let Some(target) = &self.destination {
            let mut destination = target.destination.clone();
            destination[0] = Object::Reference((first_page_of_copy + target.slot, 0));
            if target.action {
                annotation.get_mut(b"A").and_then(Object::as_dict_mut)
                    .map_err(|_| error(PDF_INVALID, "missing prepared link action"))?
                    .set("D", Object::Array(destination));
            } else {
                annotation.set("Dest", Object::Array(destination));
            }
        }
        Ok(Object::Dictionary(annotation))
    }
}

/// Write exact copies in document order without retaining the repeated PDF or
/// its page dictionaries in memory. The new catalog includes visual pages and
/// page-local links. Document-level forms, outlines and tagging are not copied.
pub fn repeat_to_path(
    source: &[u8],
    copies: usize,
    output: &Path,
    overwrite: bool,
    limits: LargeRepeatLimits,
    cancel: &AtomicBool,
) -> Result<LargeRepeatResult, YamPdfError> {
    let deadline = Instant::now().checked_add(limits.max_duration)
        .ok_or_else(|| error(INVALID_INPUT, "repeat deadline is outside the supported clock range"))?;
    check_progress(cancel, deadline)?;
    if copies == 0 {
        return Err(error(INVALID_INPUT, "repeat requires a count of at least 1"));
    }
    if limits.max_decompressed_stream_bytes == 0 || limits.max_source_graph_bytes == 0
        || source.len() > limits.max_source_bytes
    {
        return Err(error(INVALID_INPUT, "repeat source exceeds configured source limits"));
    }
    let object_limit = limits.max_objects
        .min(limits.max_xref_bytes / XREF_RECORD_BYTES)
        .min(u32::MAX as usize - 1);
    let output_page_limit = limits.max_pages.min(object_limit);
    if copies > output_page_limit {
        return Err(error(INVALID_INPUT, format!(
            "repeat count {copies} exceeds configured page or object limit {output_page_limit}",
        )));
    }
    let parent = output.parent().filter(|path| !path.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    if !parent.is_dir() {
        return Err(error(RESOURCE_MISSING, format!("output directory does not exist: {}", parent.display())));
    }
    if !overwrite && output.exists() {
        return Err(YamPdfError::new(IO_ERROR, "save", format!(
            "refusing to overwrite existing file (pass overwrite:true): {}", output.display(),
        )));
    }

    let mut document = load_merge_source(source, OPERATION, 0, limits.max_decompressed_stream_bytes)?;
    if document.objects.len() > limits.max_objects {
        return Err(error(INVALID_INPUT, "repeat source exceeds configured object limit"));
    }
    let mut source_pages = Vec::new();
    let mut source_boxes_mm = Vec::new();
    let mut source_boxes_complete = true;
    for page in document.page_iter() {
        check_progress(cancel, deadline)?;
        if source_pages.len() == output_page_limit / copies {
            return Err(error(INVALID_INPUT, format!(
                "repeat asks for more than {output_page_limit} pages or objects ({copies} copies)",
            )));
        }
        source_pages.push(page);
        if source_boxes_complete {
            let (width_mm, height_mm) = super::physical_box_mm(&document, page);
            record_source_box(&mut source_boxes_mm, &mut source_boxes_complete, width_mm, height_mm);
        }
    }
    if source_pages.is_empty() {
        return Err(error(PDF_INVALID, "the source has no page to repeat"));
    }
    if estimated_document_graph_bytes(&document, source_pages.len()) > limits.max_source_graph_bytes {
        return Err(error(INVALID_INPUT, "repeat source exceeds configured graph limit"));
    }
    validate_merge_source(&document, OPERATION, 0)?;
    let source_slots: BTreeMap<_, _> = source_pages.iter().copied().enumerate()
        .map(|(index, id)| (id, index as u32)).collect();
    if source_slots.len() != source_pages.len() {
        return Err(error(PDF_INVALID, "the source page tree refers to a page more than once"));
    }
    let total_pages = source_pages.len().checked_mul(copies)
        .filter(|total| *total <= output_page_limit)
        .ok_or_else(|| error(INVALID_INPUT, "repeat output page count exceeds configured limit"))?;
    let links = prepare_links(&mut document, &source_pages, &source_slots, cancel, deadline)?;
    let annotations_per_copy = links.iter().try_fold(0_usize, |count, page| count.checked_add(page.len()))
        .ok_or_else(|| error(INVALID_INPUT, "repeat annotation count overflow"))?;
    let annotation_objects = annotations_per_copy.checked_mul(copies)
        .ok_or_else(|| error(INVALID_INPUT, "repeat annotation count overflow"))?;
    let selected = reachable_page_ids(&document, &source_pages, |_| true, 0, OPERATION)?;
    let shared_objects = selected.len() - source_pages.len();
    let (levels, tree_size) = tree_layout(total_pages);
    let object_count = total_pages.checked_add(tree_size)
        .and_then(|total| total.checked_add(annotation_objects))
        .and_then(|total| total.checked_add(shared_objects))
        .and_then(|total| total.checked_add(1))
        .filter(|total| *total <= object_limit)
        .ok_or_else(|| error(INVALID_INPUT, "repeat output exceeds configured object or xref limit"))?;
    let first_annotation = FIRST_PAGE + (total_pages + tree_size) as u32;
    let mut next_shared = first_annotation + annotation_objects as u32;
    let mut next_annotation = first_annotation;
    let plan = prepare_merge_source_import(
        &document, source_pages, OPERATION, 0, Some(selected),
        |id| {
            if let Some(slot) = source_slots.get(&id) {
                return Ok(((FIRST_PAGE + slot, 0), false));
            }
            let mapped = (next_shared, 0);
            next_shared += 1;
            Ok((mapped, false))
        }, |_, _| check_progress(cancel, deadline),
    )?;
    check_progress(cancel, deadline)?;
    let staging = create_staging(parent, OPERATION)?;
    let file = open_staging_file(&staging.file).map_err(|failure| io_error("create staged repeat", failure))?;
    let limits = WriterLimits::conservative(limits.max_output_bytes, object_count, limits.max_xref_bytes);
    let mut writer = BoundedPdfObjectWriter::new(BufWriter::with_capacity(WRITE_BUFFER_BYTES, file), limits)
        .map_err(|failure| io_error("start repeat output", failure))?;
    writer.include_version(effective_pdf_version(&document))
        .map_err(|failure| io_error("include source PDF version", failure))?;

    let mut templates = vec![Object::Null; source_slots.len()];
    let first_source_resource = FIRST_PAGE + source_slots.len() as u32;
    emit_merge_source(document, plan, OPERATION, |id, mut object| {
        check_progress(cancel, deadline)?;
        if id.0 < first_source_resource {
            let page = object.as_dict_mut().map_err(|_| error(PDF_INVALID, "invalid repeat page dictionary"))?;
            page.remove(b"Parent");
            page.remove(b"StructParents");
            if has_reference(&object, |target| target.0 < first_source_resource) {
                return Err(unsupported("a repeat page has references to other pages outside supported links"));
            }
            templates[(id.0 - FIRST_PAGE) as usize] = object;
        } else {
            if has_reference(&object, |target| target.0 < first_source_resource) {
                return Err(unsupported("a shared repeat resource references a source page"));
            }
            write_object(&mut writer, id, &object)?;
        }
        Ok(())
    })?;

    for output_index in 0..total_pages as u32 {
        check_progress(cancel, deadline)?;
        let slot = (output_index as usize) % templates.len();
        let id = (FIRST_PAGE + output_index, 0);
        let parent = (levels[0].first_id + output_index / TREE_FANOUT as u32, 0);
        let page = templates[slot].as_dict_mut().map_err(|_| error(PDF_INVALID, "missing repeat page template"))?;
        page.set("Parent", Object::Reference(parent));
        if !links[slot].is_empty() {
            let first_page_of_copy = id.0 - slot as u32;
            let mut annotations = Vec::with_capacity(links[slot].len());
            for link in &links[slot] {
                check_progress(cancel, deadline)?;
                let annotation_id = (next_annotation, 0);
                next_annotation += 1;
                write_object(&mut writer, annotation_id, &link.copy_for_page(id, first_page_of_copy)?)?;
                annotations.push(Object::Reference(annotation_id));
            }
            page.set("Annots", Object::Array(annotations));
        }
        write_object(&mut writer, id, &templates[slot])?;
    }
    write_page_tree(&mut writer, &levels, total_pages, cancel, deadline)?;
    let root = (levels.last().expect("nonempty page tree").first_id, 0);
    write_object(&mut writer, CATALOG, &Object::Dictionary(Dictionary::from_iter([
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(root)),
    ])))?;
    check_progress(cancel, deadline)?;
    let file = writer.finish(CATALOG).map_err(|failure| io_error("finish repeat PDF", failure))?;
    file.get_ref().sync_all().map_err(|failure| io_error("sync staged repeat", failure))?;
    let output_bytes = file.get_ref().metadata().map_err(|failure| io_error("measure staged repeat", failure))?.len();
    drop(file);
    check_progress(cancel, deadline)?;
    publish_staged_file(&staging.file, output, overwrite)?;
    Ok(LargeRepeatResult {
        path: fs::canonicalize(output).unwrap_or_else(|_| output.to_path_buf()),
        pages: total_pages,
        output_bytes,
        shared_objects,
        page_tree_nodes: tree_size,
        annotation_objects,
        xref_bytes: object_count * XREF_RECORD_BYTES,
        source_boxes_mm,
        source_boxes_complete,
    })
}

#[cfg(test)]
mod tests {
    use super::{record_source_box, SourceBoxRun, MAX_SOURCE_BOX_RUNS};

    #[test]
    fn source_geometry_keeps_ordered_runs_and_marks_a_truncated_prefix() {
        let mut runs = Vec::new();
        let mut complete = true;
        record_source_box(&mut runs, &mut complete, 210.0, 297.0);
        record_source_box(&mut runs, &mut complete, 210.0, 297.0);
        record_source_box(&mut runs, &mut complete, 100.0, 200.0);
        record_source_box(&mut runs, &mut complete, 210.0, 297.0);

        assert_eq!(runs, vec![
            SourceBoxRun { width_mm: 210.0, height_mm: 297.0, pages: 2 },
            SourceBoxRun { width_mm: 100.0, height_mm: 200.0, pages: 1 },
            SourceBoxRun { width_mm: 210.0, height_mm: 297.0, pages: 1 },
        ]);
        assert!(complete);

        for index in 0..MAX_SOURCE_BOX_RUNS {
            record_source_box(&mut runs, &mut complete, (index + 1) as f64, 1.0);
        }
        assert_eq!(runs.len(), MAX_SOURCE_BOX_RUNS);
        assert!(!complete);
        record_source_box(&mut runs, &mut complete, 999.0, 1.0);
        assert_eq!(runs.len(), MAX_SOURCE_BOX_RUNS);

        let mut invalid_runs = Vec::new();
        let mut invalid_complete = true;
        record_source_box(&mut invalid_runs, &mut invalid_complete, 0.0, 100.0);
        assert!(invalid_runs.is_empty());
        assert!(!invalid_complete);
    }
}

fn tree_layout(pages: usize) -> (Vec<PageLevel>, usize) {
    // IDs are converted only after the caller validates the combined object
    // count. Use u64 here so rounding and the top-level span fit on 32-bit.
    let mut first = FIRST_PAGE as u64 + pages as u64;
    let mut children = pages as u64;
    let mut span = TREE_FANOUT;
    let mut levels = Vec::new();
    loop {
        let nodes = children.div_ceil(TREE_FANOUT);
        levels.push(PageLevel { first_id: first as u32, nodes: nodes as u32, span });
        first += nodes;
        if nodes == 1 {
            return (levels, (first - FIRST_PAGE as u64 - pages as u64) as usize);
        }
        span *= TREE_FANOUT;
        children = nodes;
    }
}

fn write_page_tree<W: Write + Seek>(
    writer: &mut BoundedPdfObjectWriter<W>,
    levels: &[PageLevel],
    pages: usize,
    cancel: &AtomicBool,
    deadline: Instant,
) -> Result<(), YamPdfError> {
    let fanout = TREE_FANOUT as u32;
    let mut child_first = FIRST_PAGE;
    let mut child_count = pages as u32;
    for (depth, level) in levels.iter().enumerate() {
        for node in 0..level.nodes {
            check_progress(cancel, deadline)?;
            let child_start = node * fanout;
            let children = (child_count - child_start).min(fanout);
            let kids = (0..children)
                .map(|offset| Object::Reference((child_first + child_start + offset, 0)))
                .collect();
            let start_page = u64::from(node) * level.span;
            let count = (pages as u64 - start_page).min(level.span) as i64;
            let mut dictionary = Dictionary::from_iter([
                ("Type", Object::Name(b"Pages".to_vec())),
                ("Kids", Object::Array(kids)),
                ("Count", Object::Integer(count)),
            ]);
            if let Some(parent) = levels.get(depth + 1) {
                dictionary.set("Parent", Object::Reference((parent.first_id + node / fanout, 0)));
            }
            write_object(writer, (level.first_id + node, 0), &Object::Dictionary(dictionary))?;
        }
        child_first = level.first_id;
        child_count = level.nodes;
    }
    Ok(())
}

fn prepare_links(
    document: &mut Document,
    source_pages: &[ObjectId],
    slots: &BTreeMap<ObjectId, u32>,
    cancel: &AtomicBool,
    deadline: Instant,
) -> Result<Vec<Vec<LinkTemplate>>, YamPdfError> {
    let mut links = Vec::with_capacity(source_pages.len());
    for id in source_pages {
        check_progress(cancel, deadline)?;
        let page = document.objects.get_mut(id).and_then(|object| object.as_dict_mut().ok())
            .ok_or_else(|| error(PDF_INVALID, "invalid source page dictionary"))?;
        let annotations = page.remove(b"Annots");
        links.push(match annotations {
            None | Some(Object::Null) => Vec::new(),
            Some(value) => resolve(document, &value)?.as_array()
                .map_err(|_| error(PDF_INVALID, "invalid source page annotations"))?
                .iter().map(|annotation| {
                    check_progress(cancel, deadline)?;
                    prepare_link(document, annotation, *id, slots)
                }).collect::<Result<Vec<_>, _>>()?,
        });
    }
    Ok(links)
}

fn prepare_link(
    document: &Document,
    annotation: &Object,
    page: ObjectId,
    slots: &BTreeMap<ObjectId, u32>,
) -> Result<LinkTemplate, YamPdfError> {
    let mut dictionary = resolve(document, annotation)?.as_dict()
        .map_err(|_| error(PDF_INVALID, "invalid link annotation"))?.clone();
    if dictionary.get(b"Subtype").and_then(Object::as_name).ok() != Some(b"Link")
        || [b"AP".as_slice(), b"AA", b"Parent", b"Popup"].iter().any(|key| dictionary.has(key))
    {
        return Err(unsupported("large repeat supports simple link annotations only"));
    }
    if dictionary.remove(b"P").is_some_and(|owner| owner.as_reference().ok() != Some(page)) {
        return Err(unsupported("link annotation belongs to a different source page"));
    }
    dictionary.remove(b"StructParent");
    let direct = dictionary.remove(b"Dest");
    let action = dictionary.remove(b"A");
    let destination = match (direct, action) {
        (Some(_), Some(_)) => return Err(unsupported("link cannot have both a destination and an action")),
        (Some(value), None) => Some(prepare_destination(value, slots, false)?),
        (None, Some(value)) => {
            let mut action = resolve(document, &value)?.as_dict()
                .map_err(|_| error(PDF_INVALID, "invalid link action"))?.clone();
            let target = match action.get(b"S").and_then(Object::as_name).ok() {
                Some(b"URI") if action.get(b"URI").and_then(Object::as_str).is_ok() => None,
                Some(b"GoTo") => Some(prepare_destination(
                    action.remove(b"D").ok_or_else(|| error(PDF_INVALID, "missing link action destination"))?,
                    slots, true,
                )?),
                _ => return Err(unsupported("large repeat supports URI and direct GoTo link actions only")),
            };
            if action.has(b"Next") {
                return Err(unsupported("chained link actions are not supported in large repeat"));
            }
            dictionary.set("A", Object::Dictionary(action));
            target
        }
        (None, None) => None,
    };
    if has_reference(&Object::Dictionary(dictionary.clone()), |_| true) {
        return Err(unsupported("link annotation references an unsupported shared object"));
    }
    Ok(LinkTemplate { dictionary, destination })
}

fn prepare_destination(value: Object, slots: &BTreeMap<ObjectId, u32>, action: bool) -> Result<LinkDestination, YamPdfError> {
    let Object::Array(mut destination) = value else {
        return Err(unsupported("large repeat supports direct page destinations only"));
    };
    let slot = destination.first().and_then(|page| page.as_reference().ok())
        .and_then(|page| slots.get(&page).copied())
        .ok_or_else(|| unsupported("link destination does not refer to a page in the source"))?;
    destination[0] = Object::Null;
    if destination.iter().any(|item| has_reference(item, |_| true)) {
        return Err(unsupported("link destination has unsupported indirect parameters"));
    }
    Ok(LinkDestination { slot, action, destination })
}

fn resolve<'a>(document: &'a Document, value: &'a Object) -> Result<&'a Object, YamPdfError> {
    match value {
        Object::Reference(id) => document.get_object(*id)
            .map_err(|_| error(PDF_INVALID, "link references a missing object")),
        _ => Ok(value),
    }
}

fn has_reference(object: &Object, includes: impl Fn(ObjectId) -> bool + Copy) -> bool {
    match object {
        Object::Reference(id) => includes(*id),
        Object::Array(items) => items.iter().any(|item| has_reference(item, includes)),
        Object::Dictionary(dict) => dict.iter().any(|(_, item)| has_reference(item, includes)),
        Object::Stream(stream) => stream.dict.iter().any(|(_, item)| has_reference(item, includes)),
        _ => false,
    }
}

fn check_progress(cancel: &AtomicBool, deadline: Instant) -> Result<(), YamPdfError> {
    if cancel.load(Ordering::Relaxed) {
        Err(error(CANCELLED, "file repeat cancelled"))
    } else if Instant::now() >= deadline {
        Err(error(CANCELLED, "file repeat deadline elapsed"))
    } else {
        Ok(())
    }
}

fn write_object<W: Write + Seek>(
    writer: &mut BoundedPdfObjectWriter<W>, id: ObjectId, object: &Object,
) -> Result<(), YamPdfError> {
    writer.write_object(id, object).map_err(|failure| io_error("write repeat object", failure))
}

fn error(code: &'static str, message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(code, OPERATION, message)
}

fn unsupported(message: &'static str) -> YamPdfError {
    error(UNSUPPORTED_CAPABILITY, message)
}

fn io_error(context: &str, failure: io::Error) -> YamPdfError {
    let code = if failure.kind() == io::ErrorKind::StorageFull { INVALID_INPUT } else { IO_ERROR };
    error(code, format!("{context}: {failure}"))
}
