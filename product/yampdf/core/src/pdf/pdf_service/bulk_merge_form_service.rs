//! Validation and output registration for the supported file-merge AcroForms.

use super::bulk_merge_service::OPERATION;
use crate::contract::errors_constant::{
    YamPdfError, INVALID_INPUT, PDF_INVALID, UNSUPPORTED_CAPABILITY,
};
use lopdf::{Dictionary, Document, Object, ObjectId, decode_text_string, text_string};
use std::collections::{BTreeMap, HashMap, HashSet};

const MAX_DEFAULT_APPEARANCE_BYTES: usize = 256;
const MAX_FIELD_NAME_BYTES: usize = 1024;
const SOURCE_FIELD_PREFIX: &str = "source-";
// Imported names can gain a source index and switch from a single-byte
// encoding to UTF-16 when merge rewrites them as PDF text strings.
#[cfg(feature = "pdf-signatures")]
const MAX_MERGED_FIELD_NAME_BYTES: usize =
    2 * (MAX_FIELD_NAME_BYTES + SOURCE_FIELD_PREFIX.len() + usize::MAX.ilog10() as usize + 2) + 2;
const HELVETICA: &[u8] = b"Helvetica";
const FORM_KEYS: &[&[u8]] = &[b"Fields", b"DR", b"DA", b"NeedAppearances", b"SigFlags"];
const FIELD_KEYS: &[&[u8]] = &[
    b"FT", b"T", b"TU", b"Ff", b"V", b"DV", b"DA", b"Q", b"MaxLen", b"Kids",
];
const WIDGET_KEYS: &[&[u8]] = &[
    b"Type", b"Subtype", b"Rect", b"P", b"Parent", b"F", b"AP", b"MK", b"BS", b"Border",
];
const SUPPORTED_TEXT_FLAGS: i64 = 0b111 | (1 << 12) | (1 << 22) | (1 << 23);

#[derive(Default)]
pub(super) struct MergedForms {
    defaults: Option<FormDefaults>,
    // Each entry refers to an imported field already charged to the output
    // object budget. It moves into the Catalog without building a second list.
    fields: Vec<Object>,
}

pub(super) struct SourceForm {
    defaults: FormDefaults,
    fields: Vec<(ObjectId, String)>,
}

#[derive(PartialEq, Eq)]
struct FormDefaults {
    appearance: Vec<u8>,
    font_name: Vec<u8>,
    encoding: Option<Vec<u8>>,
}

impl MergedForms {
    pub(super) fn include_source(
        &mut self,
        source: SourceForm,
        mapping: &BTreeMap<ObjectId, ObjectId>,
        input_index: usize,
        multiple_sources: bool,
        checkpoint: impl Fn() -> Result<(), YamPdfError>,
    ) -> Result<HashMap<ObjectId, Object>, YamPdfError> {
        match &self.defaults {
            Some(accepted) if accepted != &source.defaults => {
                return Err(form_error(
                    UNSUPPORTED_CAPABILITY,
                    input_index,
                    "incompatible default appearance or font resources",
                ));
            }
            None => self.defaults = Some(source.defaults),
            _ => {}
        }
        let mut names = HashMap::new();
        self.fields.try_reserve(source.fields.len()).map_err(|_| {
            form_error(INVALID_INPUT, input_index, "unable to reserve bounded output field references")
        })?;
        for (field, name) in source.fields {
            checkpoint()?;
            let output_id = *mapping.get(&field).ok_or_else(|| {
                form_error(PDF_INVALID, input_index, "registered field is outside the imported page graph")
            })?;
            self.fields.push(Object::Reference(output_id));
            if multiple_sources {
                names.insert(
                    output_id,
                    text_string(&format!("{SOURCE_FIELD_PREFIX}{}-{name}", input_index + 1)),
                );
            }
        }
        Ok(names)
    }

    pub(super) fn add_to_catalog(self, catalog: &mut Dictionary) {
        let Some(defaults) = self.defaults else { return };
        let mut font = Dictionary::from_iter([
            ("Type", Object::Name(b"Font".to_vec())),
            ("Subtype", Object::Name(b"Type1".to_vec())),
            ("BaseFont", Object::Name(HELVETICA.to_vec())),
        ]);
        if let Some(encoding) = defaults.encoding {
            font.set("Encoding", Object::Name(encoding));
        }
        let fonts = Dictionary::from_iter([(defaults.font_name, Object::Dictionary(font))]);
        let resources = Dictionary::from_iter([("Font", Object::Dictionary(fonts))]);
        catalog.set("AcroForm", Dictionary::from_iter([
            ("Fields", Object::Array(self.fields)),
            ("DA", Object::string_literal(defaults.appearance)),
            ("DR", Object::Dictionary(resources)),
        ]));
    }
}

pub(super) fn read_source_form(
    document: &Document,
    page_ids: &[ObjectId],
    input_index: usize,
    checkpoint: impl Fn() -> Result<(), YamPdfError>,
) -> Result<Option<SourceForm>, YamPdfError> {
    read_form(document, page_ids, input_index, MAX_FIELD_NAME_BYTES, checkpoint)
}

fn read_form(
    document: &Document,
    page_ids: &[ObjectId],
    input_index: usize,
    max_field_name_bytes: usize,
    checkpoint: impl Fn() -> Result<(), YamPdfError>,
) -> Result<Option<SourceForm>, YamPdfError> {
    let source = FormReader { document, input_index, max_field_name_bytes };
    let catalog = document.catalog().map_err(|_| source.invalid("missing source catalog"))?;
    if catalog.has(b"Perms") {
        return Err(source.unsupported("document permissions or certification signature"));
    }
    let Ok(form) = catalog.get(b"AcroForm") else { return Ok(None) };
    let form = source.dictionary(form, "invalid AcroForm dictionary")?;
    if !has_only_keys(form, FORM_KEYS, &[])
        || form.get(b"SigFlags").is_ok_and(|flags| !flags.as_i64().is_ok_and(|flags| flags == 0))
        || form.get(b"NeedAppearances").is_ok_and(|flag| !matches!(flag, Object::Boolean(false)))
    {
        return Err(source.unsupported("signed, dynamic, or unsupported AcroForm settings"));
    }
    let fields = source.array(form, b"Fields", "invalid AcroForm Fields array")?;
    let mut defaults = None;
    let mut names = HashSet::new();
    let mut registered = Vec::new();
    let mut widget_pages = HashMap::new();
    for field in fields {
        checkpoint()?;
        let field = source.field(field)?;
        if defaults.is_none() {
            defaults = Some(source.defaults(form)?);
        }
        if let (Some(appearance), Some(defaults)) = (field.appearance, &defaults) {
            source.appearance(appearance, &defaults.font_name)?;
        }
        if !names.insert(field.name.clone()) || widget_pages.insert(field.widget, field.page).is_some() {
            return Err(source.invalid("duplicate field name or widget registration"));
        }
        registered.push((field.id, field.name));
    }
    source.verify_widgets(page_ids, widget_pages, checkpoint)?;

    Ok(defaults.map(|defaults| SourceForm { defaults, fields: registered }))
}

/// Preserve the original field and resource references after validating the
/// same unsigned text-form policy used by file-backed merge.
#[cfg(feature = "pdf-signatures")]
pub(in crate::pdf) fn copy_unsigned_signing_form(
    document: &Document,
    reserved_field_names: &[&[u8]],
) -> Result<Option<Dictionary>, YamPdfError> {
    use crate::contract::errors_constant::SECURITY_POLICY;

    let invalid = |message| YamPdfError::new(PDF_INVALID, "signPdf", message);
    let catalog = document.catalog().map_err(|_| invalid("PDF catalog is missing"))?;
    let Ok(form) = catalog.get(b"AcroForm") else {
        return Ok(None);
    };
    let form = document
        .dereference(form)
        .and_then(|(_, form)| form.as_dict())
        .map_err(|_| invalid("invalid AcroForm dictionary"))?;
    let pages: Vec<_> = document.page_iter().collect();
    let validated = read_form(document, &pages, 0, MAX_MERGED_FIELD_NAME_BYTES, || Ok(())).map_err(|problem| {
        let code = if problem.code == UNSUPPORTED_CAPABILITY {
            SECURITY_POLICY
        } else {
            problem.code
        };
        YamPdfError::new(code, "signPdf", problem.message)
    })?;
    if validated.is_some_and(|source| {
        source
            .fields
            .iter()
            .any(|(_, name)| reserved_field_names.contains(&name.as_bytes()))
    }) {
        return Err(YamPdfError::new(
            SECURITY_POLICY,
            "signPdf",
            "source contains a reserved signature field name",
        ));
    }
    let mut copy = form.clone();
    if matches!(form.get(b"Fields"), Ok(Object::Reference(_))) {
        let fields = form
            .get_deref(b"Fields", document)
            .and_then(Object::as_array)
            .map_err(|_| invalid("invalid AcroForm Fields array"))?;
        copy.set("Fields", Object::Array(fields.clone()));
    }
    Ok(Some(copy))
}

struct TextField<'a> {
    id: ObjectId,
    name: String,
    widget: ObjectId,
    page: ObjectId,
    appearance: Option<&'a Object>,
}

struct FormReader<'a> {
    document: &'a Document,
    input_index: usize,
    max_field_name_bytes: usize,
}

impl<'a> FormReader<'a> {
    fn defaults(&self, form: &'a Dictionary) -> Result<FormDefaults, YamPdfError> {
        let font_error = || self.unsupported("AcroForm defaults require one standard Helvetica font");
        let resources = self.dictionary(form.get(b"DR").map_err(|_| font_error())?, "invalid AcroForm DR")?;
        let fonts = self.dictionary(
            resources.get(b"Font").map_err(|_| font_error())?,
            "invalid AcroForm Font resources",
        )?;
        if resources.len() != 1 || fonts.len() != 1 {
            return Err(font_error());
        }
        let (name, font) = fonts.iter().next().ok_or_else(font_error)?;
        let font = self.dictionary(font, "invalid AcroForm font dictionary")?;
        if name.is_empty() || name.len() > 127
            || !has_only_keys(font, &[b"Type", b"Subtype", b"BaseFont", b"Encoding"], &[])
            || font.get(b"Type").is_ok_and(|kind| !has_name(kind, b"Font"))
            || !font.get(b"Subtype").is_ok_and(|kind| has_name(kind, b"Type1"))
            || !font.get(b"BaseFont").is_ok_and(|kind| has_name(kind, HELVETICA))
        {
            return Err(font_error());
        }
        let encoding = match font.get(b"Encoding").map(Object::as_name) {
            Err(_) => None,
            Ok(Ok(value @ (b"WinAnsiEncoding" | b"MacRomanEncoding" | b"StandardEncoding"))) => Some(value.to_vec()),
            _ => return Err(font_error()),
        };
        let appearance = form.get(b"DA").map_err(|_| self.unsupported("missing AcroForm default appearance"))?;
        let appearance = self.appearance(appearance, name)?;
        Ok(FormDefaults { appearance: appearance.to_vec(), font_name: name.clone(), encoding })
    }

    fn appearance(&self, value: &'a Object, font_name: &[u8]) -> Result<&'a [u8], YamPdfError> {
        let appearance = self.resolve(value, "invalid default appearance reference")?.as_str().map_err(|_| {
            self.invalid("default appearance must be a string")
        })?;
        let unsupported = || self.unsupported("default appearance must select the declared font and optional device colors");
        if appearance.len() > MAX_DEFAULT_APPEARANCE_BYTES {
            return Err(unsupported());
        }
        let content = lopdf::content::Content::decode(appearance).map_err(|_| unsupported())?;
        let mut font_selected = false;
        for operation in content.operations {
            let operands = operation.operands.as_slice();
            match (operation.operator.as_str(), operands) {
                ("Tf", [name, size]) if has_name(name, font_name)
                    && size.as_float_f64().is_ok_and(|size| size.is_finite() && size >= 0.0) =>
                {
                    font_selected = true;
                }
                ("g", [_]) | ("rg", [_, _, _]) | ("k", [_, _, _, _])
                    if operands.iter().all(|operand| operand.as_float_f64().is_ok_and(|n| n.is_finite())) => {}
                _ => return Err(unsupported()),
            }
        }
        if !font_selected {
            return Err(unsupported());
        }
        Ok(appearance)
    }

    fn field(&self, value: &Object) -> Result<TextField<'a>, YamPdfError> {
        let field_id = value.as_reference().map_err(|_| self.unsupported("field must be an indirect object"))?;
        let field = self.object_dictionary(field_id, "invalid field object")?;
        if !field.get(b"FT").is_ok_and(|kind| has_name(kind, b"Tx")) {
            return Err(self.unsupported("only terminal text fields are supported"));
        }

        let combined = is_widget(field);
        if !has_only_keys(field, FIELD_KEYS, if combined { WIDGET_KEYS } else { &[] }) {
            return Err(self.unsupported("field has a hierarchy or unsupported settings"));
        }
        let name_object = self.resolve(self.get(field, b"T", "missing field name")?, "invalid field name reference")?;
        let name_bytes = name_object.as_str().map_err(|_| self.invalid("field name must be a string"))?;
        if name_bytes.len() > self.max_field_name_bytes {
            return Err(self.unsupported("field name exceeds the supported length"));
        }
        let name = decode_text_string(name_object).map_err(|_| self.invalid("invalid field name encoding"))?;
        if name.is_empty() || name.contains('.') || name.chars().any(char::is_control) {
            return Err(self.unsupported("field name must be a nonempty partial name without control characters or periods"));
        }
        for key in [b"V".as_slice(), b"DV", b"TU"] {
            if let Ok(value) = field.get(key) {
                self.resolve(value, "invalid field string reference")?.as_str().map_err(|_| {
                    self.invalid("field value, default, or alternate name must be a string")
                })?;
            }
        }
        if field.get(b"Ff").is_ok_and(|flags| !flags.as_i64().is_ok_and(|n| n >= 0 && n & !SUPPORTED_TEXT_FLAGS == 0))
            || field.get(b"Q").is_ok_and(|align| !align.as_i64().is_ok_and(|n| (0..=2).contains(&n)))
            || field.get(b"MaxLen").is_ok_and(|length| !length.as_i64().is_ok_and(|n| n > 0))
        {
            return Err(self.unsupported("unsupported text field flags, alignment, or length"));
        }

        let (widget_id, widget) = if combined {
            if field.has(b"Kids") || field.has(b"Parent") {
                return Err(self.unsupported("combined field and widget cannot have Kids or Parent"));
            }
            (field_id, field)
        } else {
            let kids = self.array(field, b"Kids", "terminal field requires a Kids array")?;
            let [kid] = kids.as_slice() else {
                return Err(self.unsupported("terminal field must own exactly one widget"));
            };
            let kid = kid.as_reference().map_err(|_| self.unsupported("widget must be an indirect object"))?;
            let widget = self.object_dictionary(kid, "invalid widget object")?;
            if !is_widget(widget) || widget.get(b"Parent").ok().and_then(|v| v.as_reference().ok()) != Some(field_id) {
                return Err(self.invalid("widget Parent does not refer to its registered field"));
            }
            if !has_only_keys(widget, WIDGET_KEYS, &[]) {
                return Err(self.unsupported("widget has unsupported settings"));
            }
            (kid, widget)
        };
        let page = self.verify_widget(widget)?;
        Ok(TextField { id: field_id, name, widget: widget_id, page, appearance: field.get(b"DA").ok() })
    }

    fn verify_widget(&self, widget: &'a Dictionary) -> Result<ObjectId, YamPdfError> {
        let page = self.get(widget, b"P", "widget lacks a page reference")?.as_reference()
            .map_err(|_| self.invalid("widget P must be an indirect page reference"))?;
        let rect = self.array(widget, b"Rect", "invalid widget Rect")?;
        if rect.len() != 4 || !rect.iter().all(|v| v.as_float_f64().is_ok_and(|n| n.is_finite())) {
            return Err(self.invalid("widget Rect must contain four finite coordinates"));
        }
        let appearance = self.dictionary(self.get(widget, b"AP", "widget lacks an appearance")?, "invalid widget appearance dictionary")?;
        let normal = self.resolve(self.get(appearance, b"N", "widget lacks a normal appearance")?, "invalid normal appearance reference")?;
        if !normal.as_stream().is_ok_and(|stream| stream.dict.get(b"Subtype").is_ok_and(|kind| has_name(kind, b"Form"))) {
            return Err(self.unsupported("widget normal appearance must be a Form XObject stream"));
        }
        Ok(page)
    }

    fn verify_widgets(
        &self, pages: &[ObjectId], mut pending: HashMap<ObjectId, ObjectId>,
        checkpoint: impl Fn() -> Result<(), YamPdfError>,
    ) -> Result<(), YamPdfError> {
        for &page in pages {
            checkpoint()?;
            let dictionary = self.object_dictionary(page, "invalid AcroForm page")?;
            let Ok(annotations) = dictionary.get(b"Annots") else { continue };
            let annotations = self.resolve(annotations, "invalid page annotations reference")?
                .as_array().map_err(|_| self.invalid("page Annots must be an array"))?;
            for annotation in annotations {
                checkpoint()?;
                let annotation_id = annotation.as_reference().ok();
                let dictionary = self.dictionary(annotation, "invalid page annotation")?;
                if is_widget(dictionary) && annotation_id.and_then(|id| pending.remove(&id)) != Some(page) {
                    return Err(self.invalid("widget is unregistered, repeated, or linked to the wrong page"));
                }
            }
        }
        if !pending.is_empty() {
            return Err(self.invalid("registered widget is missing from its page annotations"));
        }
        Ok(())
    }

    fn resolve(&self, value: &'a Object, problem: &str) -> Result<&'a Object, YamPdfError> {
        self.document.dereference(value).map(|(_, object)| object).map_err(|_| self.invalid(problem))
    }

    fn get(&self, dictionary: &'a Dictionary, key: &[u8], problem: &str) -> Result<&'a Object, YamPdfError> {
        dictionary.get(key).map_err(|_| self.invalid(problem))
    }

    fn dictionary(&self, value: &'a Object, problem: &str) -> Result<&'a Dictionary, YamPdfError> {
        self.resolve(value, problem)?.as_dict().map_err(|_| self.invalid(problem))
    }

    fn object_dictionary(&self, id: ObjectId, problem: &str) -> Result<&'a Dictionary, YamPdfError> {
        self.document.objects.get(&id).and_then(|value| value.as_dict().ok())
            .ok_or_else(|| self.invalid(problem))
    }

    fn array(&self, dictionary: &'a Dictionary, key: &[u8], problem: &str) -> Result<&'a Vec<Object>, YamPdfError> {
        self.resolve(self.get(dictionary, key, problem)?, problem)?.as_array().map_err(|_| self.invalid(problem))
    }

    fn invalid(&self, problem: &str) -> YamPdfError {
        form_error(PDF_INVALID, self.input_index, problem)
    }

    fn unsupported(&self, problem: &str) -> YamPdfError {
        form_error(UNSUPPORTED_CAPABILITY, self.input_index, problem)
    }
}

fn has_name(value: &Object, expected: &[u8]) -> bool {
    value.as_name().is_ok_and(|name| name == expected)
}

fn is_widget(dictionary: &Dictionary) -> bool {
    dictionary.get(b"Subtype").is_ok_and(|kind| has_name(kind, b"Widget"))
}

fn has_only_keys(dictionary: &Dictionary, allowed: &[&[u8]], extra: &[&[u8]]) -> bool {
    dictionary.iter().all(|(name, _)| allowed.contains(&name.as_slice()) || extra.contains(&name.as_slice()))
}

fn form_error(code: &'static str, index: usize, problem: &str) -> YamPdfError {
    YamPdfError::new(code, OPERATION, format!("input {index} AcroForm: {problem}"))
}
