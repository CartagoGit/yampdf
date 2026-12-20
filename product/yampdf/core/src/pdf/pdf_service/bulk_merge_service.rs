//! File-backed merge using the shared per-source PDF importer.

use super::bounded_page_tree_service::BoundedPageTree;
use super::bounded_pdf_writer_service::{
    BoundedPdfObjectWriter, WriterLimits, CLASSIC_XREF_OFFSET_MAX, XREF_RECORD_BYTES,
};
use super::bulk_merge_form_service::{MergedForms, read_source_form};
use super::{
    effective_pdf_version, emit_merge_source, load_merge_source, prepare_merge_source_import,
    preserve_pdf_version,
};
use crate::contract::errors_constant::{
    YamPdfError, CANCELLED, INVALID_INPUT, IO_ERROR, RESOURCE_MISSING,
};
use crate::io::save_service::publish_staged_file;
use crate::pdf::image_dedup_service::{image_identity, is_image_xobject};
use lopdf::{Dictionary, Document, Object, ObjectId};
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fs::{self, File, OpenOptions};
use std::io::{BufWriter, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};

pub(super) const OPERATION: &str = "mergeFiles";
const READ_CHUNK_BYTES: usize = 64 * 1024;
const WRITE_BUFFER_BYTES: usize = 64 * 1024;
static STAGING_SEQ: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy)]
enum ImageAlias {
    EarlierOutput,
    SourceObject(ObjectId),
}

#[derive(Clone, Copy)]
enum ImageDecision {
    EarlierOutput(ObjectId),
    SourceObject(ObjectId),
    Canonical([u8; 32]),
}

#[derive(Debug, Clone, Copy)]
pub struct BulkMergeLimits {
    pub max_inputs: usize,
    pub max_input_file_bytes: u64,
    pub max_total_input_bytes: u64,
    /// Includes the destination Pages and Catalog objects.
    pub max_objects: usize,
    pub max_pages: usize,
    pub max_output_bytes: u64,
    pub max_xref_bytes: usize,
    pub max_xref_offset: u64,
    /// Maximum decoded bytes for any object or xref stream while parsing one input.
    pub max_decompressed_stream_bytes: usize,
    /// Estimated retained graph ceiling for each fully parsed source document.
    pub max_source_graph_bytes: usize,
    /// Deadline checked between reads, imports, writes and before publication.
    pub max_duration: Duration,
}

impl BulkMergeLimits {
    pub const fn conservative(
        max_inputs: usize,
        max_input_file_bytes: u64,
        max_total_input_bytes: u64,
        max_objects: usize,
        max_pages: usize,
        max_output_bytes: u64,
        max_xref_bytes: usize,
        max_decompressed_stream_bytes: usize,
        max_source_graph_bytes: usize,
    ) -> Self {
        Self {
            max_inputs,
            max_input_file_bytes,
            max_total_input_bytes,
            max_objects,
            max_pages,
            max_output_bytes,
            max_xref_bytes,
            max_xref_offset: CLASSIC_XREF_OFFSET_MAX,
            max_decompressed_stream_bytes,
            max_source_graph_bytes,
            max_duration: Duration::from_secs(600),
        }
    }

    fn validate(self) -> Result<Self, YamPdfError> {
        if self.max_objects < 2 {
            return Err(invalid(
                "object limit must reserve Pages and Catalog objects",
            ));
        }
        if self.max_xref_bytes / XREF_RECORD_BYTES < 2 {
            return Err(invalid(
                "xref metadata limit must reserve Pages and Catalog records",
            ));
        }
        if self.max_inputs == 0 || self.max_pages == 0 {
            return Err(invalid("input and page limits must be nonzero"));
        }
        if self.max_decompressed_stream_bytes == 0 || self.max_source_graph_bytes == 0 {
            return Err(invalid(
                "decompressed stream and source graph limits must be nonzero",
            ));
        }
        Ok(self)
    }
}

pub(super) struct StagingGuard {
    directory: PathBuf,
    pub(super) file: PathBuf,
}

impl Drop for StagingGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.directory);
    }
}

/// Merge ordered regular files to a same-directory staging file, then publish
/// it atomically. Reachable page graphs are retained, equivalent image XObjects
/// share one output object, and each parsed source is released after emission.
pub fn merge_files_to_path<P: AsRef<Path>>(
    inputs: &[P],
    output: &Path,
    overwrite: bool,
    limits: BulkMergeLimits,
    cancel: &AtomicBool,
) -> Result<PathBuf, YamPdfError> {
    merge_files_to_path_with_receipt(inputs, output, overwrite, limits, cancel)
        .map(|receipt| receipt.path)
}

#[derive(Debug)]
pub struct FileMergeReceipt {
    pub path: PathBuf,
    pub pages: usize,
    pub byte_length: u64,
}

/// Merge files and return metadata measured from the staged output.
pub fn merge_files_to_path_with_receipt<P: AsRef<Path>>(
    inputs: &[P],
    output: &Path,
    overwrite: bool,
    limits: BulkMergeLimits,
    cancel: &AtomicBool,
) -> Result<FileMergeReceipt, YamPdfError> {
    let limits = limits.validate()?;
    let deadline = Instant::now()
        .checked_add(limits.max_duration)
        .ok_or_else(|| invalid("merge deadline is outside the supported clock range"))?;
    if inputs.is_empty() {
        return Err(YamPdfError::new(
            INVALID_INPUT,
            OPERATION,
            "merge requires at least one input",
        ));
    }
    if inputs.len() > limits.max_inputs {
        return Err(invalid("input count exceeds configured limit"));
    }
    if !overwrite && output.exists() {
        return Err(YamPdfError::new(
            IO_ERROR,
            "save",
            format!(
                "refusing to overwrite existing file (pass overwrite:true): {}",
                output.display()
            ),
        ));
    }
    let parent = output
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    if !parent.is_dir() {
        return Err(YamPdfError::new(
            RESOURCE_MISSING,
            OPERATION,
            format!("output directory does not exist: {}", parent.display()),
        ));
    }
    check_progress(cancel, deadline)?;

    let staging = create_staging(parent, OPERATION)?;
    let file = open_staging_file(&staging.file)
        .map_err(|error| io_error(format!("create staging file: {error}")))?;
    let mut writer_limits = WriterLimits::conservative(
        limits.max_output_bytes,
        limits.max_objects,
        limits.max_xref_bytes,
    );
    writer_limits.max_xref_offset = limits.max_xref_offset;
    let mut writer = BoundedPdfObjectWriter::new(BufWriter::with_capacity(WRITE_BUFFER_BYTES, file), writer_limits)
        .map_err(|error| writer_error("start output", error))?;

    // Reserve fixed low IDs so imported page dictionaries can point to the
    // destination tree while each source is emitted. Out-of-order xref output
    // is handled by the bounded writer.
    let pages_id = (1, 0);
    let catalog_id = (2, 0);
    let mut next_id = 3_u32;
    let mut version = Document::with_version("1.0");
    let mut imported_objects = 0_usize;
    let mut total_input_bytes = 0_u64;
    let mut merged_forms = MergedForms::default();
    let mut canonical_images = HashMap::<[u8; 32], ObjectId>::new();
    let output_object_limit = limits
        .max_objects
        .min(limits.max_xref_bytes / XREF_RECORD_BYTES);
    let mut page_tree = BoundedPageTree::new(pages_id, limits.max_pages.min(output_object_limit - 2), OPERATION);

    for (input_index, input_path) in inputs.iter().enumerate() {
        check_progress(cancel, deadline)?;
        let (bytes, input_len) = read_regular_file(
            input_path.as_ref(),
            input_index,
            total_input_bytes,
            limits,
            cancel,
            deadline,
        )?;
        total_input_bytes = total_input_bytes
            .checked_add(input_len)
            .ok_or_else(|| invalid("total input byte count overflow"))?;
        let src = load_merge_source(
            &bytes,
            OPERATION,
            input_index,
            limits.max_decompressed_stream_bytes,
        )?;
        drop(bytes);

        if src.objects.len() > limits.max_objects {
            return Err(indexed_invalid(
                input_index,
                "source object count exceeds configured limit",
            ));
        }
        let remaining_pages = limits.max_pages.saturating_sub(page_tree.pages());
        let mut source_page_ids = Vec::new();
        for page_id in src.page_iter() {
            if source_page_ids.len() >= remaining_pages {
                return Err(indexed_invalid(
                    input_index,
                    "page count exceeds configured limit",
                ));
            }
            source_page_ids.push(page_id);
        }
        let estimated_graph_bytes =
            super::estimated_document_graph_bytes(&src, source_page_ids.len());
        if estimated_graph_bytes > limits.max_source_graph_bytes {
            return Err(indexed_invalid(
                input_index,
                format!(
                    "parsed source graph estimate {estimated_graph_bytes} exceeds configured limit {}",
                    limits.max_source_graph_bytes,
                ),
            ));
        }
        super::validate_merge_source(&src, OPERATION, input_index)?;
        let source_form = read_source_form(&src, &source_page_ids, input_index, || {
            check_progress(cancel, deadline)
        })?;
        let initially_reachable = reachable_source_ids(&src, &source_page_ids, None, |_| true, input_index, OPERATION)?;
        let mut local_images = HashMap::<[u8; 32], ObjectId>::new();
        let mut image_decisions = HashMap::<ObjectId, ImageDecision>::new();
        for source_id in &initially_reachable {
            let Some(object) = src.objects.get(source_id) else {
                continue;
            };
            if !is_image_xobject(object) {
                continue;
            }
            let Some(identity) = image_identity(&src, *source_id) else {
                continue;
            };
            if let Some(output_id) = canonical_images.get(&identity) {
                image_decisions.insert(*source_id, ImageDecision::EarlierOutput(*output_id));
            } else if let Some(canonical_source_id) = local_images.get(&identity) {
                image_decisions.insert(
                    *source_id,
                    ImageDecision::SourceObject(*canonical_source_id),
                );
            } else {
                if canonical_images
                    .len()
                    .checked_add(local_images.len())
                    .is_none_or(|count| count >= output_object_limit - 2)
                {
                    return Err(indexed_invalid(
                        input_index,
                        "unique image count exceeds retained object limit",
                    ));
                }
                local_images.insert(identity, *source_id);
                image_decisions.insert(*source_id, ImageDecision::Canonical(identity));
            }
        }
        let aliases: HashMap<ObjectId, ImageAlias> = image_decisions
            .iter()
            .filter_map(|(source_id, decision)| match decision {
                ImageDecision::EarlierOutput(_) => Some((*source_id, ImageAlias::EarlierOutput)),
                ImageDecision::SourceObject(canonical_source_id) => {
                    Some((*source_id, ImageAlias::SourceObject(*canonical_source_id)))
                }
                ImageDecision::Canonical(_) => None,
            })
            .collect();
        let selected_ids =
            reachable_source_ids(&src, &source_page_ids, Some(&aliases), |_| true, input_index, OPERATION)?;
        let alias_count = selected_ids
            .iter()
            .filter(|source_id| aliases.contains_key(source_id))
            .count();
        let selected_object_count = selected_ids.len().saturating_sub(alias_count);
        let next_objects = imported_objects
            .checked_add(selected_object_count)
            .ok_or_else(|| invalid("total retained object count overflow"))?;
        let next_pages = page_tree.pages().checked_add(source_page_ids.len())
            .ok_or_else(|| invalid("total page count overflow"))?;
        let tree_nodes = page_tree.extra_nodes(next_pages)
            .ok_or_else(|| invalid("page tree object count overflow"))?;
        if next_objects.checked_add(tree_nodes).is_none_or(|count| count > output_object_limit - 2) {
            return Err(indexed_invalid(
                input_index,
                "retained object count exceeds configured limit",
            ));
        }

        preserve_pdf_version(&mut version, effective_pdf_version(&src));
        writer
            .include_version(&version.version)
            .map_err(|error| writer_error("include PDF version", error))?;
        let mut local_output_ids = HashMap::<ObjectId, ObjectId>::new();
        let mut pending_canonical_images = Vec::<([u8; 32], ObjectId, ObjectId)>::new();
        let plan = prepare_merge_source_import(
            &src,
            source_page_ids.clone(),
            OPERATION,
            input_index,
            Some(selected_ids.clone()),
            |source_id| match image_decisions.get(&source_id).copied() {
                Some(ImageDecision::EarlierOutput(output_id)) => Ok((output_id, true)),
                Some(ImageDecision::SourceObject(canonical_source_id)) => {
                    let output_id = local_output_ids
                        .get(&canonical_source_id)
                        .copied()
                        .ok_or_else(|| {
                            indexed_invalid(
                                input_index,
                                "local image canonical was not mapped first",
                            )
                        })?;
                    Ok((output_id, true))
                }
                Some(ImageDecision::Canonical(identity)) => {
                    let output_id = allocate_output_id(&mut next_id, input_index)?;
                    local_output_ids.insert(source_id, output_id);
                    pending_canonical_images.push((identity, source_id, output_id));
                    Ok((output_id, false))
                }
                None => Ok((allocate_output_id(&mut next_id, input_index)?, false)),
            },
            |_, _| Ok(()),
        )?;
        let mut field_names = source_form
            .map(|source| {
                merged_forms.include_source(
                    source,
                    &plan.mapping,
                    input_index,
                    inputs.len() > 1,
                    || check_progress(cancel, deadline),
                )
            })
            .transpose()?;
        let mut page_parents = HashMap::with_capacity(plan.page_ids.len());
        for &page_id in &plan.page_ids {
            check_progress(cancel, deadline)?;
            let parent = page_tree.push(page_id, || allocate_output_id(&mut next_id, input_index), |id, object| {
                writer.write_object(id, &object).map_err(|error| writer_error("write destination page tree", error))
            })?;
            page_parents.insert(page_id, parent);
        }
        emit_merge_source(src, plan, OPERATION, |new_id, mut object| {
            check_progress(cancel, deadline)?;
            if let Some(&parent) = page_parents.get(&new_id) {
                let page = object
                    .as_dict_mut()
                    .map_err(|_| indexed_invalid(input_index, "page object is not a dictionary"))?;
                page.set("Parent", Object::Reference(parent));
            }
            if let Some(name) = field_names.as_mut().and_then(|names| names.remove(&new_id)) {
                let field = object.as_dict_mut().map_err(|_| {
                    indexed_invalid(input_index, "imported form field is not a dictionary")
                })?;
                field.set("T", name);
            }
            writer.write_object(new_id, &object).map_err(|error| {
                writer_error(
                    &format!("write input {input_index} object {new_id:?}"),
                    error,
                )
            })
        })?;
        for (identity, source_id, output_id) in pending_canonical_images {
            if selected_ids.contains(&source_id) {
                canonical_images.entry(identity).or_insert(output_id);
            }
        }
        imported_objects = next_objects;
    }

    check_progress(cancel, deadline)?;
    let pages = page_tree.pages();
    page_tree.finish(|id, object| {
        check_progress(cancel, deadline)?;
        writer.write_object(id, &object).map_err(|error| writer_error("write destination page tree", error))
    })?;
    check_progress(cancel, deadline)?;
    let mut catalog = Dictionary::from_iter([
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ]);
    merged_forms.add_to_catalog(&mut catalog);
    writer
        .write_object(catalog_id, &Object::Dictionary(catalog))
        .map_err(|error| writer_error("write destination catalog", error))?;

    let mut output_file = writer
        .finish(catalog_id)
        .map_err(|error| writer_error("finish PDF", error))?;
    output_file.flush().map_err(|error| io_error(format!("flush staged output: {error}")))?;
    let output_file = output_file.into_inner().map_err(|error| io_error(format!("close staged output: {error}")))?;
    output_file
        .sync_all()
        .map_err(|error| io_error(format!("sync staged output: {error}")))?;
    let byte_length = output_file.metadata()
        .map_err(|error| io_error(format!("measure staged output: {error}")))?
        .len();
    check_progress(cancel, deadline)?;
    publish_staged_file(&staging.file, output, overwrite)?;
    drop(staging);
    Ok(FileMergeReceipt {
        path: fs::canonicalize(output).unwrap_or_else(|_| output.to_path_buf()),
        pages,
        byte_length,
    })
}

fn read_regular_file(
    path: &Path,
    input_index: usize,
    prior_total: u64,
    limits: BulkMergeLimits,
    cancel: &AtomicBool,
    deadline: Instant,
) -> Result<(Vec<u8>, u64), YamPdfError> {
    let path_metadata = fs::metadata(path)
        .map_err(|error| indexed_io(input_index, format!("stat {}: {error}", path.display())))?;
    if !path_metadata.is_file() {
        return Err(indexed_invalid(input_index, "input is not a regular file"));
    }
    if path_metadata.len() > limits.max_input_file_bytes {
        return Err(indexed_invalid(
            input_index,
            "input file exceeds per-file byte limit",
        ));
    }
    if prior_total
        .checked_add(path_metadata.len())
        .is_none_or(|total| total > limits.max_total_input_bytes)
    {
        return Err(indexed_invalid(
            input_index,
            "inputs exceed cumulative byte limit",
        ));
    }
    let mut file = open_input(path)
        .map_err(|error| indexed_io(input_index, format!("open {}: {error}", path.display())))?;
    let metadata = file
        .metadata()
        .map_err(|error| indexed_io(input_index, format!("stat {}: {error}", path.display())))?;
    if !metadata.is_file() {
        return Err(indexed_invalid(input_index, "input is not a regular file"));
    }
    if metadata.len() > limits.max_input_file_bytes {
        return Err(indexed_invalid(
            input_index,
            "input file exceeds per-file byte limit",
        ));
    }
    if prior_total
        .checked_add(metadata.len())
        .is_none_or(|total| total > limits.max_total_input_bytes)
    {
        return Err(indexed_invalid(
            input_index,
            "inputs exceed cumulative byte limit",
        ));
    }
    let mut bytes = Vec::new();
    let reserve = usize::try_from(metadata.len()).map_err(|_| {
        indexed_invalid(
            input_index,
            "input length does not fit memory address space",
        )
    })?;
    bytes
        .try_reserve_exact(reserve)
        .map_err(|_| indexed_invalid(input_index, "unable to reserve bounded input buffer"))?;
    let mut chunk = [0_u8; READ_CHUNK_BYTES];
    loop {
        check_progress(cancel, deadline)?;
        let read = file.read(&mut chunk).map_err(|error| {
            indexed_io(input_index, format!("read {}: {error}", path.display()))
        })?;
        if read == 0 {
            break;
        }
        let next_len = (bytes.len() as u64)
            .checked_add(read as u64)
            .ok_or_else(|| indexed_invalid(input_index, "input byte count overflow"))?;
        if next_len > limits.max_input_file_bytes {
            return Err(indexed_invalid(
                input_index,
                "input grew beyond per-file byte limit while reading",
            ));
        }
        if prior_total
            .checked_add(next_len)
            .is_none_or(|total| total > limits.max_total_input_bytes)
        {
            return Err(indexed_invalid(
                input_index,
                "inputs exceed cumulative byte limit",
            ));
        }
        if bytes.capacity() - bytes.len() < read {
            bytes
                .try_reserve_exact(read)
                .map_err(|_| indexed_invalid(input_index, "unable to grow bounded input buffer"))?;
        }
        bytes.extend_from_slice(&chunk[..read]);
    }
    let bytes_read = bytes.len() as u64;
    Ok((bytes, bytes_read))
}

fn open_input(path: &Path) -> std::io::Result<File> {
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        // The path can change after stat. Open without waiting on a pipe, then
        // verify the descriptor is a regular file before reading any bytes.
        options.custom_flags(libc::O_NONBLOCK | libc::O_NOCTTY);
    }
    options.open(path)
}

fn allocate_output_id(next_id: &mut u32, input_index: usize) -> Result<ObjectId, YamPdfError> {
    let id = *next_id;
    *next_id = next_id
        .checked_add(1)
        .ok_or_else(|| indexed_invalid(input_index, "output object id overflow"))?;
    Ok((id, 0))
}

pub(super) fn reachable_page_ids(
    src: &Document,
    page_ids: &[ObjectId],
    include: impl Fn(ObjectId) -> bool,
    input_index: usize,
    operation: &str,
) -> Result<BTreeSet<ObjectId>, YamPdfError> {
    reachable_source_ids(src, page_ids, None, include, input_index, operation)
}

fn reachable_source_ids(
    src: &Document,
    page_ids: &[ObjectId],
    aliases: Option<&HashMap<ObjectId, ImageAlias>>,
    include: impl Fn(ObjectId) -> bool,
    input_index: usize,
    operation: &str,
) -> Result<BTreeSet<ObjectId>, YamPdfError> {
    let page_set: HashSet<ObjectId> = page_ids.iter().copied().collect();
    let mut pending = page_ids.to_vec();
    for page_id in page_ids {
        let page = src
            .get_object(*page_id)
            .and_then(Object::as_dict)
            .map_err(|error| {
                YamPdfError::new(
                    crate::contract::errors_constant::PDF_INVALID,
                    operation,
                    format!("input {input_index} has an invalid page {page_id:?}: {error}"),
                )
            })?;
        for key in super::MERGE_INHERITED_PAGE_KEYS {
            if page.get(key).is_err() {
                if let Some(value) = super::inherited_value(src, *page_id, key) {
                    collect_references(&value, false, &mut pending);
                }
            }
        }
    }

    let mut reachable = BTreeSet::new();
    while let Some(source_id) = pending.pop() {
        if !include(source_id) || !reachable.insert(source_id) {
            continue;
        }
        if let Some(alias) = aliases.and_then(|aliases| aliases.get(&source_id)) {
            if let ImageAlias::SourceObject(canonical_source_id) = alias {
                pending.push(*canonical_source_id);
            }
            continue;
        }
        let object = src.objects.get(&source_id).ok_or_else(|| {
            YamPdfError::new(
                crate::contract::errors_constant::PDF_INVALID,
                operation,
                format!("input {input_index} references missing object {source_id:?}"),
            )
        })?;
        collect_references(object, page_set.contains(&source_id), &mut pending);
    }
    Ok(reachable)
}

fn collect_references(object: &Object, omit_parent: bool, pending: &mut Vec<ObjectId>) {
    match object {
        Object::Reference(source_id) => pending.push(*source_id),
        Object::Array(items) => {
            for item in items {
                collect_references(item, false, pending);
            }
        }
        Object::Dictionary(dictionary) => {
            for (key, value) in dictionary.iter() {
                if omit_parent && key.as_slice() == b"Parent" {
                    continue;
                }
                collect_references(value, false, pending);
            }
        }
        Object::Stream(stream) => {
            for (_, value) in stream.dict.iter() {
                collect_references(value, false, pending);
            }
        }
        _ => {}
    }
}

pub(super) fn create_staging(parent: &Path, operation: &str) -> Result<StagingGuard, YamPdfError> {
    let io_error = |message| YamPdfError::new(IO_ERROR, operation, message);
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|error| io_error(format!("read staging clock: {error}")))?
        .as_nanos();
    for _ in 0..32 {
        let sequence = STAGING_SEQ.fetch_add(1, Ordering::Relaxed);
        let directory = parent.join(format!(
            ".yampdf-bulk-{stamp:x}-{}-{sequence:x}",
            std::process::id()
        ));
        match create_private_directory(&directory) {
            Ok(()) => {
                return Ok(StagingGuard {
                    file: directory.join("out.pdf"),
                    directory,
                })
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(io_error(format!("create staging directory: {error}"))),
        }
    }
    Err(io_error("unable to allocate unique staging directory".to_owned()))
}

fn create_private_directory(path: &Path) -> std::io::Result<()> {
    let mut builder = fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder.create(path)
}

pub(super) fn open_staging_file(path: &Path) -> std::io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.open(path)
}

fn check_progress(cancel: &AtomicBool, deadline: Instant) -> Result<(), YamPdfError> {
    if cancel.load(Ordering::Relaxed) {
        Err(YamPdfError::new(
            CANCELLED,
            OPERATION,
            "file merge cancelled",
        ))
    } else if Instant::now() >= deadline {
        Err(YamPdfError::new(
            CANCELLED,
            OPERATION,
            "file merge deadline elapsed",
        ))
    } else {
        Ok(())
    }
}

fn invalid(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(INVALID_INPUT, OPERATION, message)
}

fn indexed_invalid(input_index: usize, message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(
        INVALID_INPUT,
        OPERATION,
        format!("input {input_index} {}", message.into()),
    )
}

fn indexed_io(input_index: usize, message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(
        IO_ERROR,
        OPERATION,
        format!("input {input_index} {}", message.into()),
    )
}

fn io_error(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(IO_ERROR, OPERATION, message)
}

fn writer_error(context: &str, error: std::io::Error) -> YamPdfError {
    if error.kind() == ErrorKind::StorageFull
        && error
            .to_string()
            .starts_with("configured PDF writer limit:")
    {
        invalid(format!(
            "{context}: configured output resource limit exceeded ({error})"
        ))
    } else {
        io_error(format!("{context}: {error}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pdf::pdf_service::inspect;
    use lopdf::Stream;
    use std::process::Command;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn limits() -> BulkMergeLimits {
        BulkMergeLimits::conservative(
            4,
            1024 * 1024,
            4 * 1024 * 1024,
            100,
            8,
            1024 * 1024,
            100 * 16,
            1024 * 1024,
            16 * 1024 * 1024,
        )
    }

    fn input_pdf(version: &str, width: i64, height: i64, sample: &[u8]) -> Vec<u8> {
        input_pdf_with_extra_objects(version, width, height, sample, 0)
    }

    fn input_pdf_with_extra_objects(
        version: &str,
        width: i64,
        height: i64,
        sample: &[u8],
        extra_objects: usize,
    ) -> Vec<u8> {
        let mut document = Document::with_version(version);
        let pages_id = document.new_object_id();
        let page_id = document.new_object_id();
        let image_id = document.new_object_id();
        let content_id = document.new_object_id();
        let catalog_id = document.new_object_id();

        let mut image_dict = Dictionary::new();
        image_dict.set("Type", Object::Name(b"XObject".to_vec()));
        image_dict.set("Subtype", Object::Name(b"Image".to_vec()));
        image_dict.set("Width", Object::Integer(1));
        image_dict.set("Height", Object::Integer(1));
        image_dict.set("ColorSpace", Object::Name(b"DeviceRGB".to_vec()));
        image_dict.set("BitsPerComponent", Object::Integer(8));
        document.objects.insert(
            image_id,
            Object::Stream(Stream::new(image_dict, sample.to_vec())),
        );
        document.objects.insert(
            content_id,
            Object::Stream(Stream::new(Dictionary::new(), b"q Q\n".to_vec())),
        );

        let mut xobjects = Dictionary::new();
        xobjects.set("Im0", Object::Reference(image_id));
        let mut resources = Dictionary::new();
        resources.set("XObject", Object::Dictionary(xobjects));
        document.objects.insert(
            page_id,
            Object::Dictionary(Dictionary::from_iter([
                ("Type", Object::Name(b"Page".to_vec())),
                ("Parent", Object::Reference(pages_id)),
                ("Contents", Object::Reference(content_id)),
            ])),
        );
        document.objects.insert(
            pages_id,
            Object::Dictionary(Dictionary::from_iter([
                ("Type", Object::Name(b"Pages".to_vec())),
                ("Kids", Object::Array(vec![Object::Reference(page_id)])),
                ("Count", 1.into()),
                (
                    "MediaBox",
                    Object::Array(vec![0.into(), 0.into(), width.into(), height.into()]),
                ),
                ("Resources", Object::Dictionary(resources)),
            ])),
        );
        document.objects.insert(
            catalog_id,
            Object::Dictionary(Dictionary::from_iter([
                ("Type", Object::Name(b"Catalog".to_vec())),
                ("Pages", Object::Reference(pages_id)),
            ])),
        );
        for _ in 0..extra_objects {
            let id = document.new_object_id();
            document.objects.insert(id, Object::Null);
        }
        document.trailer.set("Root", Object::Reference(catalog_id));
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    fn test_dir() -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "yampdf-bulk-files-{}-{stamp:x}",
            std::process::id()
        ));
        fs::create_dir(&path).unwrap();
        path
    }

    #[test]
    fn files_merge_in_order_materializes_inherited_geometry_and_qpdf_accepts_output() {
        let directory = test_dir();
        let first = directory.join("first.pdf");
        let second = directory.join("second.pdf");
        let output = directory.join("merged.pdf");
        fs::write(&first, input_pdf("1.4", 360, 420, b"first-image-bytes")).unwrap();
        fs::write(&second, input_pdf("1.7", 720, 840, b"second-image-bytes")).unwrap();

        let result = merge_files_to_path(
            &[&first, &second],
            &output,
            false,
            limits(),
            &AtomicBool::new(false),
        )
        .unwrap();
        assert_eq!(result, fs::canonicalize(&output).unwrap());
        let bytes = fs::read(&output).unwrap();
        let document = Document::load_mem(&bytes).unwrap();
        assert_eq!(document.version, "1.7");
        let info = inspect(&bytes, "inspect").unwrap();
        assert_eq!(info.pages, 2);
        assert!((info.boxes_mm[0].0 - 127.0).abs() < 0.01);
        assert!((info.boxes_mm[1].0 - 254.0).abs() < 0.01);
        for (page_number, expected_sample) in [
            (1, b"first-image-bytes".as_slice()),
            (2, b"second-image-bytes".as_slice()),
        ] {
            let page_id = document.get_pages()[&page_number];
            let page = document.get_object(page_id).unwrap().as_dict().unwrap();
            assert!(
                page.get(b"MediaBox").is_ok(),
                "inherited MediaBox must be materialized"
            );
            assert!(
                page.get(b"Resources").is_ok(),
                "inherited Resources must be materialized"
            );
            let image_id = page
                .get(b"Resources")
                .unwrap()
                .as_dict()
                .unwrap()
                .get(b"XObject")
                .unwrap()
                .as_dict()
                .unwrap()
                .get(b"Im0")
                .unwrap()
                .as_reference()
                .unwrap();
            assert_eq!(
                document
                    .get_object(image_id)
                    .unwrap()
                    .as_stream()
                    .unwrap()
                    .content,
                expected_sample
            );
        }

        let checked = Command::new("docker")
            .args([
                "run",
                "--rm",
                "--network",
                "none",
                "-v",
                &format!("{}:/scratch:ro", directory.display()),
                "-w",
                "/scratch",
                "yampdf-toolbox",
                "qpdf",
                "--check",
                "merged.pdf",
            ])
            .output()
            .unwrap();
        assert!(
            checked.status.success(),
            "qpdf --check: {}",
            String::from_utf8_lossy(&checked.stderr)
        );
        let pages = Command::new("docker")
            .args([
                "run",
                "--rm",
                "--network",
                "none",
                "-v",
                &format!("{}:/scratch:ro", directory.display()),
                "-w",
                "/scratch",
                "yampdf-toolbox",
                "qpdf",
                "--show-npages",
                "merged.pdf",
            ])
            .output()
            .unwrap();
        assert!(pages.status.success());
        assert_eq!(String::from_utf8_lossy(&pages.stdout).trim(), "2");

        let existing = fs::read(&output).unwrap();
        let error =
            merge_files_to_path(&[&first], &output, false, limits(), &AtomicBool::new(false))
                .unwrap_err();
        assert_eq!(error.code, IO_ERROR);
        assert_eq!(
            fs::read(&output).unwrap(),
            existing,
            "no-overwrite refusal must preserve destination"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn cancellation_and_file_size_limits_leave_no_output_or_staging_directory() {
        let directory = test_dir();
        let input = directory.join("input.pdf");
        let output = directory.join("cancelled.pdf");
        fs::write(&input, input_pdf("1.4", 360, 420, b"image")).unwrap();
        let error =
            merge_files_to_path(&[&input], &output, false, limits(), &AtomicBool::new(true))
                .unwrap_err();
        assert_eq!(error.code, CANCELLED);
        assert!(!output.exists());
        assert_eq!(
            fs::read_dir(&directory).unwrap().count(),
            1,
            "staging directory is cleaned on cancellation"
        );

        let mut tiny = limits();
        tiny.max_input_file_bytes = 8;
        let error = merge_files_to_path(&[&input], &output, false, tiny, &AtomicBool::new(false))
            .unwrap_err();
        assert_eq!(error.code, INVALID_INPUT);
        assert!(!output.exists());
        assert_eq!(
            fs::read_dir(&directory).unwrap().count(),
            1,
            "staging directory is cleaned on input cap failure"
        );

        let invalid = directory.join("invalid.pdf");
        let late_output = directory.join("late-invalid.pdf");
        fs::write(&invalid, b"%PDF-1.4\nbroken").unwrap();
        let error = merge_files_to_path(
            &[&input, &invalid],
            &late_output,
            false,
            limits(),
            &AtomicBool::new(false),
        )
        .unwrap_err();
        assert_eq!(error.code, crate::contract::errors_constant::PDF_INVALID);
        assert!(
            !late_output.exists(),
            "a late invalid input must not publish the partial merge"
        );
        assert_eq!(
            fs::read_dir(&directory).unwrap().count(),
            2,
            "staging directory is cleaned after a late failure"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn elapsed_deadline_does_not_publish_or_create_staging() {
        let directory = test_dir();
        let input = directory.join("source.pdf");
        let output = directory.join("deadline.pdf");
        fs::write(&input, input_pdf("1.4", 360, 420, b"sample")).unwrap();
        let mut bounded = limits();
        bounded.max_duration = Duration::ZERO;

        let error =
            merge_files_to_path(&[&input], &output, false, bounded, &AtomicBool::new(false))
                .unwrap_err();
        assert_eq!(error.code, CANCELLED);
        assert!(error.message.contains("deadline elapsed"));
        assert!(!output.exists());
        assert_eq!(fs::read_dir(&directory).unwrap().count(), 1);
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn cancellation_during_object_emission_discards_staging_output() {
        let directory = test_dir();
        let input = directory.join("large-object-table.pdf");
        let output = directory.join("cancel-during-emission.pdf");
        fs::write(
            &input,
            input_pdf_with_extra_objects("1.4", 360, 420, b"sample", 20_000),
        )
        .unwrap();
        let mut bounded = limits();
        bounded.max_input_file_bytes = 4 * 1024 * 1024;
        bounded.max_total_input_bytes = 4 * 1024 * 1024;
        bounded.max_objects = 25_000;
        bounded.max_xref_bytes = 25_000 * 16;
        bounded.max_output_bytes = 4 * 1024 * 1024;

        let cancel = std::sync::Arc::new(AtomicBool::new(false));
        let watcher_cancel = cancel.clone();
        let watcher_directory = directory.clone();
        let watcher = std::thread::spawn(move || {
            let deadline = std::time::Instant::now() + std::time::Duration::from_secs(3);
            while std::time::Instant::now() < deadline {
                if let Ok(entries) = fs::read_dir(&watcher_directory) {
                    for entry in entries.flatten() {
                        if entry
                            .file_name()
                            .to_string_lossy()
                            .starts_with(".yampdf-bulk-")
                        {
                            let staged = entry.path().join("out.pdf");
                            if fs::metadata(staged)
                                .map(|metadata| metadata.len() > 64)
                                .unwrap_or(false)
                            {
                                watcher_cancel.store(true, Ordering::Relaxed);
                                return;
                            }
                        }
                    }
                }
                std::thread::yield_now();
            }
            watcher_cancel.store(true, Ordering::Relaxed);
        });

        let result = merge_files_to_path(&[&input], &output, false, bounded, &cancel);
        watcher.join().unwrap();
        assert_eq!(result.unwrap_err().code, CANCELLED);
        assert!(!output.exists());
        assert_eq!(
            fs::read_dir(&directory).unwrap().count(),
            1,
            "staging output is removed after mid-merge cancellation"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn equivalent_images_share_one_object_and_unreachable_source_roots_are_pruned() {
        let directory = test_dir();
        let first = directory.join("first.pdf");
        let second = directory.join("second.pdf");
        let output = directory.join("merged.pdf");
        let same_image = b"identical-image-samples";
        fs::write(&first, input_pdf("1.4", 360, 420, same_image)).unwrap();
        fs::write(&second, input_pdf("1.7", 720, 840, same_image)).unwrap();

        merge_files_to_path(
            &[&first, &second],
            &output,
            false,
            limits(),
            &AtomicBool::new(false),
        )
        .unwrap();
        let bytes = fs::read(&output).unwrap();
        let document = Document::load_mem(&bytes).unwrap();
        assert_eq!(document.get_pages().len(), 2);
        let page_images = document
            .get_pages()
            .values()
            .map(|page_id| {
                let page = document.get_object(*page_id).unwrap().as_dict().unwrap();
                page.get(b"Resources")
                    .unwrap()
                    .as_dict()
                    .unwrap()
                    .get(b"XObject")
                    .unwrap()
                    .as_dict()
                    .unwrap()
                    .get(b"Im0")
                    .unwrap()
                    .as_reference()
                    .unwrap()
            })
            .collect::<Vec<_>>();
        assert_eq!(
            page_images[0], page_images[1],
            "equivalent images across input files share the first image object"
        );
        let image_count = document
            .objects
            .values()
            .filter(|object| is_image_xobject(object))
            .count();
        assert_eq!(image_count, 1);
        assert_eq!(
            document.objects.len(),
            7,
            "source Pages/Catalog and unreachable roots are not emitted"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn parsed_source_graph_estimate_is_bounded_per_input() {
        let directory = test_dir();
        let input = directory.join("graph.pdf");
        let output = directory.join("merged.pdf");
        fs::write(&input, input_pdf("1.4", 360, 420, b"sample")).unwrap();
        let mut bounded = limits();
        bounded.max_source_graph_bytes = 128;

        let error =
            merge_files_to_path(&[&input], &output, false, bounded, &AtomicBool::new(false))
                .unwrap_err();
        assert_eq!(error.code, crate::contract::errors_constant::INVALID_INPUT);
        assert!(error.message.contains("parsed source graph estimate"));
        assert!(!output.exists());
        assert_eq!(
            fs::read_dir(&directory).unwrap().count(),
            1,
            "no staging directory remains after graph-cap rejection"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn object_stream_decompression_is_bounded_during_load() {
        let directory = test_dir();
        let input = directory.join("object-stream.pdf");
        let output = directory.join("merged.pdf");
        let mut document = Document::load_mem(&input_pdf("1.7", 360, 420, b"sample")).unwrap();
        let options = lopdf::SaveOptions::builder()
            .use_object_streams(true)
            .use_xref_streams(true)
            .build();
        let mut bytes = Vec::new();
        document.save_with_options(&mut bytes, options).unwrap();
        assert!(bytes
            .windows(b"/ObjStm".len())
            .any(|window| window == b"/ObjStm"));
        fs::write(&input, bytes).unwrap();

        let mut bounded = limits();
        bounded.max_decompressed_stream_bytes = 8;
        let error =
            merge_files_to_path(&[&input], &output, false, bounded, &AtomicBool::new(false))
                .unwrap_err();
        assert_eq!(error.code, crate::contract::errors_constant::PDF_INVALID);
        assert!(error.message.contains("input 0"));
        assert!(!output.exists());
        assert_eq!(
            fs::read_dir(&directory).unwrap().count(),
            1,
            "no staging directory remains after decompression-cap rejection"
        );
        fs::remove_dir_all(directory).unwrap();
    }
}
