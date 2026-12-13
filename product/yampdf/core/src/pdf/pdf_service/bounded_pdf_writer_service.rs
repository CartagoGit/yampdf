//! Bounded, file-backed PDF object serialization prototype.
//!
//! This writes new indirect objects without retaining them in a lopdf Document.
//! Callers own reference remapping and page-tree construction, then write the
//! page tree/catalog objects (which may have reserved low IDs) and finish with
//! the catalog's root object id.

use lopdf::{Dictionary, Object, ObjectId, Writer};
use std::io::{self, ErrorKind, Seek, SeekFrom, Write};
use std::mem::size_of;

pub const CLASSIC_XREF_OFFSET_MAX: u64 = 9_999_999_999;
pub const XREF_RECORD_BYTES: usize = size_of::<XrefRecord>();
const HEADER: &[u8] = b"%PDF-1.0\n%\xE2\xE3\xCF\xD3\n";
const VERSION_OFFSET: u64 = 5;

#[derive(Debug, Clone, Copy)]
pub struct WriterLimits {
    pub max_bytes: u64,
    pub max_objects: usize,
    pub max_xref_bytes: usize,
    /// A tighter test/operator cap is allowed; the ISO classic-xref ceiling
    /// is still enforced even if this field is configured higher.
    pub max_xref_offset: u64,
}

impl WriterLimits {
    pub const fn conservative(max_bytes: u64, max_objects: usize, max_xref_bytes: usize) -> Self {
        Self {
            max_bytes,
            max_objects,
            max_xref_bytes,
            max_xref_offset: CLASSIC_XREF_OFFSET_MAX,
        }
    }

    fn validate(self) -> io::Result<Self> {
        if self.max_xref_offset > CLASSIC_XREF_OFFSET_MAX {
            return Err(invalid("classic xref offset cap cannot exceed ten digits"));
        }
        if self.max_bytes < HEADER.len() as u64 {
            return Err(capacity("byte limit cannot hold the PDF header"));
        }
        Ok(self)
    }
}

#[derive(Debug, Clone, Copy)]
struct XrefRecord {
    id: u32,
    generation: u16,
    offset: u64,
}

/// The fields fit in one 16-byte record on the target Rust ABIs. The explicit
/// max_xref_bytes check also uses `size_of` so other ABIs remain bounded.
struct BoundedSink<W> {
    inner: W,
    max_bytes: u64,
    position: u64,
    high_water: u64,
}

impl<W: Write + Seek> BoundedSink<W> {
    fn new(mut inner: W, max_bytes: u64) -> io::Result<Self> {
        let position = inner.stream_position()?;
        if position != 0 {
            return Err(invalid(
                "PDF writer requires a sink positioned at byte zero",
            ));
        }
        Ok(Self {
            inner,
            max_bytes,
            position,
            high_water: 0,
        })
    }

    fn into_inner(self) -> W {
        self.inner
    }
}

impl<W: Write + Seek> Write for BoundedSink<W> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        let requested_end = self.position
            .checked_add(buf.len() as u64)
            .ok_or_else(|| capacity("output byte position overflow"))?;
        if requested_end.max(self.high_water) > self.max_bytes {
            return Err(capacity("PDF output exceeds configured byte limit"));
        }
        let written = self.inner.write(buf)?;
        self.position += written as u64;
        self.high_water = self.high_water.max(self.position);
        Ok(written)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.inner.flush()
    }
}

impl<W: Write + Seek> Seek for BoundedSink<W> {
    fn seek(&mut self, position: SeekFrom) -> io::Result<u64> {
        self.position = self.inner.seek(position)?;
        Ok(self.position)
    }

    fn stream_position(&mut self) -> io::Result<u64> {
        Ok(self.position)
    }
}

/// Serializes indirect objects incrementally and emits a classic xref table.
/// Object numbers may be written in any order; the bounded xref records are
/// sorted in place at finish and gaps use compact subsections.
pub struct BoundedPdfObjectWriter<W> {
    sink: BoundedSink<W>,
    entries: Vec<XrefRecord>,
    limits: WriterLimits,
    effective_version: (u8, u8),
    failed: bool,
    finished: bool,
}

impl<W: Write + Seek> BoundedPdfObjectWriter<W> {
    pub fn new(sink: W, limits: WriterLimits) -> io::Result<Self> {
        let limits = limits.validate()?;
        let record_limit = limits
            .max_objects
            .min(limits.max_xref_bytes / size_of::<XrefRecord>());
        let mut entries = Vec::new();
        entries
            .try_reserve_exact(record_limit)
            .map_err(|_| capacity("unable to reserve the bounded xref index"))?;
        let mut sink = BoundedSink::new(sink, limits.max_bytes)?;
        sink.write_all(HEADER)?;
        Ok(Self {
            sink,
            entries,
            limits,
            effective_version: (1, 0),
            failed: false,
            finished: false,
        })
    }

    /// Retain the greatest source PDF version observed so far. The fixed-size
    /// header is patched at finish, after all input versions are known.
    pub fn include_version(&mut self, version: &str) -> io::Result<()> {
        self.ensure_writable()?;
        let parsed = parse_version(version)?;
        self.effective_version = self.effective_version.max(parsed);
        Ok(())
    }

    /// Write one indirect object. A failed body write poisons the writer; its
    /// caller must discard the staging sink.
    pub fn write_object(&mut self, id: ObjectId, object: &Object) -> io::Result<()> {
        self.ensure_writable()?;
        let (number, generation) = id;
        if number == 0 {
            return Err(invalid(
                "object number zero is reserved for the free xref entry",
            ));
        }
        if generation != 0 {
            return Err(invalid("new merged PDF objects must use generation zero"));
        }
        if self.entries.len() >= self.limits.max_objects {
            return Err(capacity("PDF object count exceeds configured limit"));
        }
        let next_xref_bytes = self
            .entries
            .len()
            .checked_add(1)
            .and_then(|count| count.checked_mul(size_of::<XrefRecord>()))
            .ok_or_else(|| capacity("xref metadata size overflow"))?;
        if next_xref_bytes > self.limits.max_xref_bytes {
            return Err(capacity("xref metadata exceeds configured byte limit"));
        }
        let offset = self.sink.stream_position()?;
        if offset > self.limits.max_xref_offset || offset > CLASSIC_XREF_OFFSET_MAX {
            return Err(capacity(
                "object offset exceeds classic xref ten-digit limit",
            ));
        }

        let result = write_indirect(&mut self.sink, number, generation, object);
        if let Err(error) = result {
            self.failed = true;
            return Err(error);
        }
        self.entries.push(XrefRecord {
            id: number,
            generation,
            offset,
        });
        Ok(())
    }

    /// Finish the PDF, patch the effective version, and return the sink.
    pub fn finish(mut self, root: ObjectId) -> io::Result<W> {
        self.ensure_writable()?;
        self.entries.sort_unstable_by_key(|entry| entry.id);
        if self.entries.windows(2).any(|pair| pair[0].id == pair[1].id) {
            return Err(invalid("duplicate object id in PDF output"));
        }
        if root.1 != 0 || !self.entries.iter().any(|entry| entry.id == root.0) {
            return Err(invalid(
                "trailer root must name a written generation-zero object",
            ));
        }
        let size = self
            .entries
            .last()
            .map(|entry| entry.id)
            .unwrap_or(0)
            .checked_add(1)
            .ok_or_else(|| capacity("PDF object table size overflow"))?;
        let xref_offset = self.sink.stream_position()?;
        if xref_offset > self.limits.max_xref_offset || xref_offset > CLASSIC_XREF_OFFSET_MAX {
            return Err(capacity("startxref exceeds classic xref ten-digit limit"));
        }
        self.write_xref()?;
        let trailer = Object::Dictionary(Dictionary::from_iter([
            ("Size", Object::Integer(i64::from(size))),
            ("Root", Object::Reference(root)),
        ]));
        self.sink.write_all(b"trailer\n")?;
        Writer::write_object(&mut self.sink, &trailer)?;
        write!(self.sink, "\nstartxref\n{xref_offset}\n%%EOF\n")?;
        self.patch_header()?;
        self.sink.flush()?;
        self.finished = true;
        Ok(self.sink.into_inner())
    }

    fn write_xref(&mut self) -> io::Result<()> {
        self.sink.write_all(b"xref\n0 1\n0000000000 65535 f \n")?;
        let mut start = 0;
        while start < self.entries.len() {
            let first_id = self.entries[start].id;
            let mut end = start + 1;
            while end < self.entries.len()
                && self.entries[end - 1].id.checked_add(1) == Some(self.entries[end].id)
            {
                end += 1;
            }
            writeln!(self.sink, "{first_id} {}", end - start)?;
            for record in &self.entries[start..end] {
                // Width is a minimum, so the hard cap above must remain the
                // authoritative check before formatting.
                if record.offset > CLASSIC_XREF_OFFSET_MAX {
                    return Err(capacity("xref entry does not fit its fixed-width fields"));
                }
                writeln!(
                    self.sink,
                    "{:010} {:05} n ",
                    record.offset, record.generation
                )?;
            }
            start = end;
        }
        Ok(())
    }

    fn patch_header(&mut self) -> io::Result<()> {
        let end = self.sink.stream_position()?;
        let version = format!("{}.{}", self.effective_version.0, self.effective_version.1);
        self.sink.seek(SeekFrom::Start(VERSION_OFFSET))?;
        self.sink.write_all(version.as_bytes())?;
        self.sink.seek(SeekFrom::Start(end))?;
        Ok(())
    }

    fn ensure_writable(&self) -> io::Result<()> {
        if self.finished || self.failed {
            return Err(invalid("PDF writer is finished or poisoned"));
        }
        Ok(())
    }
}

fn write_indirect<W: Write + Seek>(
    sink: &mut W,
    id: u32,
    generation: u16,
    object: &Object,
) -> io::Result<()> {
    writeln!(sink, "{id} {generation} obj")?;
    if Writer::need_separator(object) {
        sink.write_all(b" ")?;
    }
    Writer::write_object(sink, object)?;
    if Writer::need_end_separator(object) {
        sink.write_all(b" ")?;
    }
    sink.write_all(b"\nendobj\n")
}

fn parse_version(version: &str) -> io::Result<(u8, u8)> {
    let (major, minor) = version
        .split_once('.')
        .ok_or_else(|| invalid("PDF version must have major.minor form"))?;
    if major.len() != 1 || minor.len() != 1 {
        return Err(invalid(
            "PDF header supports one-digit major and minor versions",
        ));
    }
    let major = major
        .parse::<u8>()
        .map_err(|_| invalid("invalid PDF major version"))?;
    let minor = minor
        .parse::<u8>()
        .map_err(|_| invalid("invalid PDF minor version"))?;
    Ok((major, minor))
}

fn invalid(message: &'static str) -> io::Error {
    io::Error::new(ErrorKind::InvalidInput, message)
}

fn capacity(message: &'static str) -> io::Error {
    io::Error::new(
        ErrorKind::StorageFull,
        format!("configured PDF writer limit: {message}"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{Document, Stream};
    use std::fs;
    use std::path::PathBuf;
    use std::process::Command;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn limits() -> WriterLimits {
        WriterLimits::conservative(1024 * 1024, 16, 16 * size_of::<XrefRecord>())
    }

    fn page(parent: u32, width: i64, height: i64, stream: u32) -> Object {
        let mut xobjects = Dictionary::new();
        xobjects.set("Im0", Object::Reference((stream, 0)));
        let mut resources = Dictionary::new();
        resources.set("XObject", Object::Dictionary(xobjects));
        Object::Dictionary(Dictionary::from_iter([
            ("Type", Object::Name(b"Page".to_vec())),
            ("Parent", Object::Reference((parent, 0))),
            (
                "MediaBox",
                Object::Array(vec![0.into(), 0.into(), width.into(), height.into()]),
            ),
            ("Resources", Object::Dictionary(resources)),
        ]))
    }

    fn two_page_bytes() -> Vec<u8> {
        let mut writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), limits()).unwrap();
        writer.include_version("1.7").unwrap();
        let stream = Stream::new(Dictionary::new(), b"sample-stream-bytes".to_vec());
        writer
            .write_object((1, 0), &Object::Stream(stream))
            .unwrap();
        writer.write_object((4, 0), &page(7, 300, 400, 1)).unwrap();
        writer.write_object((6, 0), &page(7, 600, 800, 1)).unwrap();
        writer
            .write_object(
                (7, 0),
                &Object::Dictionary(Dictionary::from_iter([
                    ("Type", Object::Name(b"Pages".to_vec())),
                    (
                        "Kids",
                        Object::Array(vec![Object::Reference((4, 0)), Object::Reference((6, 0))]),
                    ),
                    ("Count", 2.into()),
                ])),
            )
            .unwrap();
        writer
            .write_object(
                (9, 0),
                &Object::Dictionary(Dictionary::from_iter([
                    ("Type", Object::Name(b"Catalog".to_vec())),
                    ("Pages", Object::Reference((7, 0))),
                ])),
            )
            .unwrap();
        writer.finish((9, 0)).unwrap().into_inner()
    }

    fn late_tree_bytes() -> Vec<u8> {
        let mut writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), limits()).unwrap();
        writer.include_version("1.7").unwrap();
        writer.write_object((5, 0), &page(1, 210, 297, 4)).unwrap();
        writer
            .write_object(
                (4, 0),
                &Object::Stream(Stream::new(
                    Dictionary::new(),
                    b"late-tree-forward-ref".to_vec(),
                )),
            )
            .unwrap();
        writer
            .write_object(
                (2, 0),
                &Object::Dictionary(Dictionary::from_iter([
                    ("Type", Object::Name(b"Catalog".to_vec())),
                    ("Pages", Object::Reference((1, 0))),
                ])),
            )
            .unwrap();
        writer
            .write_object(
                (1, 0),
                &Object::Dictionary(Dictionary::from_iter([
                    ("Type", Object::Name(b"Pages".to_vec())),
                    ("Kids", Object::Array(vec![Object::Reference((5, 0))])),
                    ("Count", 1.into()),
                ])),
            )
            .unwrap();
        writer.finish((2, 0)).unwrap().into_inner()
    }

    #[test]
    fn ordered_mixed_pages_and_stream_bytes_round_trip() {
        let bytes = two_page_bytes();
        assert!(bytes.starts_with(b"%PDF-1.7\n"));
        let document = Document::load_mem(&bytes).unwrap();
        let pages = document.get_pages();
        assert_eq!(pages.len(), 2);
        let first = document.get_object(pages[&1]).unwrap().as_dict().unwrap();
        let second = document.get_object(pages[&2]).unwrap().as_dict().unwrap();
        assert_eq!(
            first.get(b"MediaBox").unwrap().as_array().unwrap()[2]
                .as_i64()
                .unwrap(),
            300
        );
        assert_eq!(
            second.get(b"MediaBox").unwrap().as_array().unwrap()[2]
                .as_i64()
                .unwrap(),
            600
        );
        let stream = document.get_object((1, 0)).unwrap().as_stream().unwrap();
        assert_eq!(stream.content, b"sample-stream-bytes");
    }

    #[test]
    fn byte_object_and_xref_capacity_fail_closed() {
        let header_len = HEADER.len() as u64;
        let mut tiny = WriterLimits::conservative(header_len + 12, 4, 4 * size_of::<XrefRecord>());
        let mut writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), tiny).unwrap();
        let error = writer
            .write_object(
                (1, 0),
                &Object::String(vec![b'x'; 200], lopdf::StringFormat::Literal),
            )
            .unwrap_err();
        assert_eq!(error.kind(), ErrorKind::StorageFull);

        tiny = WriterLimits::conservative(1024, 1, size_of::<XrefRecord>());
        let mut writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), tiny).unwrap();
        writer.write_object((1, 0), &Object::Null).unwrap();
        assert_eq!(
            writer
                .write_object((2, 0), &Object::Null)
                .unwrap_err()
                .kind(),
            ErrorKind::StorageFull
        );

        tiny = WriterLimits::conservative(1024, 4, size_of::<XrefRecord>());
        let mut writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), tiny).unwrap();
        writer.write_object((1, 0), &Object::Null).unwrap();
        assert_eq!(
            writer
                .write_object((2, 0), &Object::Null)
                .unwrap_err()
                .kind(),
            ErrorKind::StorageFull
        );
    }

    #[test]
    fn duplicate_ids_and_large_offsets_are_rejected_but_out_of_order_writes_are_valid() {
        let mut writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), limits()).unwrap();
        writer.write_object((4, 0), &Object::Null).unwrap();
        writer.write_object((3, 0), &Object::Null).unwrap();
        writer.write_object((4, 0), &Object::Null).unwrap();
        assert_eq!(
            writer.finish((3, 0)).unwrap_err().kind(),
            ErrorKind::InvalidInput
        );

        let mut small_offset = limits();
        small_offset.max_xref_offset = HEADER.len() as u64 - 1;
        let mut writer =
            BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), small_offset).unwrap();
        assert_eq!(
            writer
                .write_object((1, 0), &Object::Null)
                .unwrap_err()
                .kind(),
            ErrorKind::StorageFull
        );

        let mut startxref_offset = limits();
        startxref_offset.max_xref_offset = HEADER.len() as u64 + 1;
        let mut writer =
            BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), startxref_offset).unwrap();
        writer.write_object((1, 0), &Object::Null).unwrap();
        assert_eq!(
            writer.finish((1, 0)).unwrap_err().kind(),
            ErrorKind::StorageFull
        );
    }

    #[test]
    fn reserved_catalog_and_pages_ids_allow_forward_references_and_late_tree_write() {
        // Pages=1 and Catalog=2 can be written after objects that refer to them.
        let bytes = late_tree_bytes();
        assert!(bytes.starts_with(b"%PDF-1.7\n"));
        let document = Document::load_mem(&bytes).unwrap();
        let pages = document.get_pages();
        assert_eq!(pages.len(), 1);
        let page = document.get_object(pages[&1]).unwrap().as_dict().unwrap();
        assert_eq!(
            page.get(b"MediaBox").unwrap().as_array().unwrap()[2]
                .as_i64()
                .unwrap(),
            210
        );
        assert_eq!(
            document
                .get_object((4, 0))
                .unwrap()
                .as_stream()
                .unwrap()
                .content,
            b"late-tree-forward-ref"
        );
    }

    #[test]
    fn trailer_root_must_name_a_written_object() {
        let writer = BoundedPdfObjectWriter::new(Cursor::new(Vec::new()), limits()).unwrap();
        assert_eq!(
            writer.finish((1, 0)).unwrap_err().kind(),
            ErrorKind::InvalidInput
        );
    }

    #[test]
    fn qpdf_accepts_sparse_xref_subsections_and_ordered_page_tree() {
        let dir = temp_dir();
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("out.pdf");
        fs::write(&path, two_page_bytes()).unwrap();
        let file_name = path.file_name().unwrap().to_string_lossy().to_string();
        let qpdf = Command::new("qpdf").arg("--check").arg(&path).output();
        let output = match qpdf {
            Ok(result) => {
                assert!(
                    result.status.success(),
                    "qpdf --check: {}",
                    String::from_utf8_lossy(&result.stderr)
                );
                Command::new("qpdf")
                    .arg("--show-npages")
                    .arg(&path)
                    .output()
                    .unwrap()
            }
            Err(_) => {
                let root = path.parent().unwrap();
                Command::new("docker")
                    .args([
                        "run",
                        "--rm",
                        "--network",
                        "none",
                        "-v",
                        &format!("{}:/scratch:ro", root.display()),
                        "-w",
                        "/scratch",
                        "yampdf-toolbox",
                        "qpdf",
                        "--show-npages",
                        &file_name,
                    ])
                    .output()
                    .expect("qpdf or docker must be available")
            }
        };
        assert!(
            output.status.success(),
            "qpdf page count: {}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "2");
        let check = if Command::new("qpdf").arg("--version").output().is_ok() {
            Command::new("qpdf")
                .arg("--check")
                .arg(&path)
                .output()
                .unwrap()
        } else {
            Command::new("docker")
                .args([
                    "run",
                    "--rm",
                    "--network",
                    "none",
                    "-v",
                    &format!("{}:/scratch:ro", path.parent().unwrap().display()),
                    "-w",
                    "/scratch",
                    "yampdf-toolbox",
                    "qpdf",
                    "--check",
                    &file_name,
                ])
                .output()
                .unwrap()
        };
        assert!(
            check.status.success(),
            "qpdf --check: {}",
            String::from_utf8_lossy(&check.stderr)
        );
        let late_path = dir.join("late-tree.pdf");
        fs::write(&late_path, late_tree_bytes()).unwrap();
        let late_check = match Command::new("qpdf").arg("--check").arg(&late_path).output() {
            Ok(result) => result,
            Err(_) => Command::new("docker")
                .args([
                    "run",
                    "--rm",
                    "--network",
                    "none",
                    "-v",
                    &format!("{}:/scratch:ro", dir.display()),
                    "-w",
                    "/scratch",
                    "yampdf-toolbox",
                    "qpdf",
                    "--check",
                    "late-tree.pdf",
                ])
                .output()
                .unwrap(),
        };
        assert!(
            late_check.status.success(),
            "qpdf late-tree --check: {}",
            String::from_utf8_lossy(&late_check.stderr)
        );
        fs::remove_dir_all(dir).unwrap();
    }

    fn temp_dir() -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!(
            "yampdf-bounded-writer-{}-{stamp:x}",
            std::process::id()
        ))
    }

    use std::io::Cursor;
}
