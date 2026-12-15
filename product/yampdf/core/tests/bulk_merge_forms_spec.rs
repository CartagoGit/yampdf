//! File-merge AcroForm regressions using generated, non-sensitive fixtures.

use lopdf::{Dictionary, Document, Object, ObjectId, decode_text_string};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use yampdf::pdf_service::{BulkMergeLimits, merge_files_to_path};

#[path = "support/bulk_pdf_form_fixture_helper.rs"]
mod bulk_pdf_form_fixture_helper;
use bulk_pdf_form_fixture_helper::{FIELD, Form, PAGE, ROOT, SITE, SOURCE_FORM, fixture};

struct Scratch(PathBuf);

impl Scratch {
    fn new() -> Self {
        let clock = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let directory = std::env::temp_dir().join(format!("yampdf-bulk-forms-{}-{clock}", std::process::id()));
        fs::create_dir(&directory).unwrap();
        Self(directory)
    }

    fn save(&self, name: &str, mut document: Document) -> PathBuf {
        let path = self.0.join(name);
        document.save(&path).unwrap();
        path
    }

    fn assert_no_staging(&self) {
        assert!(!self.has_staging());
    }

    fn has_staging(&self) -> bool {
        fs::read_dir(&self.0).unwrap().any(|entry| {
            entry.unwrap().file_name().to_string_lossy().starts_with(".yampdf-bulk-")
        })
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn limits() -> BulkMergeLimits {
    BulkMergeLimits::conservative(
        32_000, 32 * 1024, 128 * 1024 * 1024, 500_000, 32_000, 128 * 1024 * 1024,
        8_000_000, 1024 * 1024, 4 * 1024 * 1024,
    )
}

fn merge(paths: &[&Path], output: &Path) {
    merge_files_to_path(paths, output, false, limits(), &AtomicBool::new(false)).unwrap();
}

fn object_dict(document: &Document, id: ObjectId) -> &Dictionary {
    document.get_object(id).unwrap().as_dict().unwrap()
}

fn dictionary_at<'a>(document: &'a Document, dictionary: &'a Dictionary, key: &[u8]) -> &'a Dictionary {
    dictionary.get_deref(key, document).unwrap().as_dict().unwrap()
}

fn ordered_fixture(scratch: &Scratch) -> PathBuf {
    let a = scratch.save("a.pdf", fixture(Form::Split, 180, "first"));
    let plain = scratch.save("plain.pdf", fixture(Form::None, 230, "plain"));
    let b = scratch.save("b.pdf", fixture(Form::Combined, 260, "second"));
    let output = scratch.0.join("merged.pdf");
    merge(&[&a, &plain, &b, &a], &output);
    output
}

#[test]
fn files_keep_order_and_register_distinct_fields_widgets_and_links() {
    let scratch = Scratch::new();
    let document = Document::load(ordered_fixture(&scratch)).unwrap();
    let form = dictionary_at(&document, document.catalog().unwrap(), b"AcroForm");
    assert_eq!(form.get(b"DA").unwrap().as_str().unwrap(), b"/Helv 0 Tf 0 g");
    let resources = dictionary_at(&document, form, b"DR");
    let fonts = dictionary_at(&document, resources, b"Font");
    let font = dictionary_at(&document, fonts, b"Helv");
    assert_eq!(font.get(b"BaseFont").unwrap().as_name().unwrap(), b"Helvetica");

    let fields = form.get(b"Fields").unwrap().as_array().unwrap();
    assert_eq!(fields.len(), 3);
    let mut registered = fields.iter();
    let pages = document.get_pages();
    assert_eq!(pages.len(), 4);
    for ((_, page_id), (width, marker, ordinal, combined)) in pages.into_iter().zip([
        (180, "first", Some(1), false),
        (230, "plain", None, false),
        (260, "second", Some(3), true),
        (180, "first", Some(4), false),
    ]) {
        let page = object_dict(&document, page_id);
        let media = page.get(b"MediaBox").unwrap().as_array().unwrap();
        assert_eq!(media[2].as_i64().unwrap(), width);
        let crop = page.get(b"CropBox").unwrap().as_array().unwrap();
        assert_eq!(crop[2].as_i64().unwrap(), width - 10);
        assert_eq!(page.get(b"Rotate").unwrap().as_i64().unwrap(), 90);
        assert!(String::from_utf8_lossy(&document.get_page_content(page_id)).contains(marker));
        let Some(ordinal) = ordinal else {
            assert!(!page.has(b"Annots"));
            continue;
        };
        let field_id = registered.next().unwrap().as_reference().unwrap();
        let field = object_dict(&document, field_id);
        assert_eq!(decode_text_string(field.get(b"T").unwrap()).unwrap(), format!("source-{ordinal}-Étiquette"));
        assert_eq!(decode_text_string(field.get(b"V").unwrap()).unwrap(), marker);
        assert_eq!(decode_text_string(field.get(b"DV").unwrap()).unwrap(), "default");
        assert_eq!(field.get(b"Ff").unwrap().as_i64().unwrap(), 2);
        assert_eq!(field.get(b"DA").unwrap().as_str().unwrap(), b"/Helv 10 Tf 0 g");
        let annotations = page.get(b"Annots").unwrap().as_array().unwrap();
        let widget_id = annotations[0].as_reference().unwrap();
        let widget = object_dict(&document, widget_id);
        if combined {
            assert_eq!(widget_id, field_id);
        } else {
            assert_eq!(field.get(b"Kids").unwrap().as_array().unwrap()[0].as_reference().unwrap(), widget_id);
            assert_eq!(widget.get(b"Parent").unwrap().as_reference().unwrap(), field_id);
        }
        assert_eq!(widget.get(b"P").unwrap().as_reference().unwrap(), page_id);
        let appearance = dictionary_at(&document, widget, b"AP");
        let appearance = appearance.get_deref(b"N", &document).unwrap().as_stream().unwrap();
        assert!(String::from_utf8_lossy(&appearance.content).contains(marker));
        let direct = object_dict(&document, annotations[1].as_reference().unwrap());
        let action = object_dict(&document, annotations[2].as_reference().unwrap());
        let uri = object_dict(&document, annotations[3].as_reference().unwrap());
        for (link, key) in [(direct, b"Dest".as_slice()), (dictionary_at(&document, action, b"A"), b"D")] {
            assert_eq!(link.get(key).unwrap().as_array().unwrap()[0].as_reference().unwrap(), page_id);
        }
        assert_eq!(dictionary_at(&document, uri, b"A").get(b"URI").unwrap().as_str().unwrap(), SITE);
    }
    assert!(registered.next().is_none());
    scratch.assert_no_staging();
}

#[test]
fn no_form_keeps_catalog_without_acroform_and_single_source_keeps_names() {
    let scratch = Scratch::new();
    let plain = scratch.save("plain.pdf", fixture(Form::None, 180, "plain"));
    let form = scratch.save("form.pdf", fixture(Form::Split, 180, "form"));
    let output = scratch.0.join("plain-result.pdf");
    let mut bounds = limits();
    bounds.max_objects = 5;
    merge_files_to_path(&[&plain], &output, false, bounds, &AtomicBool::new(false)).unwrap();
    assert!(!Document::load(output).unwrap().catalog().unwrap().has(b"AcroForm"));

    let output = scratch.0.join("form-result.pdf");
    merge(&[&form], &output);
    let document = Document::load(output).unwrap();
    let form = dictionary_at(&document, document.catalog().unwrap(), b"AcroForm");
    let id = form.get(b"Fields").unwrap().as_array().unwrap()[0].as_reference().unwrap();
    assert_eq!(decode_text_string(object_dict(&document, id).get(b"T").unwrap()).unwrap(), "Étiquette");
}

fn dictionary_mut(document: &mut Document, id: ObjectId) -> &mut Dictionary {
    document.objects.get_mut(&id).unwrap().as_dict_mut().unwrap()
}

#[test]
fn complex_signed_malformed_or_resource_incompatible_forms_fail_atomically() {
    let scratch = Scratch::new();
    let good = scratch.save("good.pdf", fixture(Form::Split, 180, "good"));
    let output = scratch.0.join("existing.pdf");
    fs::write(&output, b"keep existing output").unwrap();

    let mut signed = fixture(Form::Split, 180, "signed");
    dictionary_mut(&mut signed, FIELD).set("FT", "Sig");
    dictionary_mut(&mut signed, SOURCE_FORM).remove(b"DA");
    dictionary_mut(&mut signed, SOURCE_FORM).remove(b"DR");
    let mut certified = fixture(Form::None, 180, "certified");
    dictionary_mut(&mut certified, ROOT).set("Perms", Dictionary::new());
    let mut dynamic = fixture(Form::Split, 180, "xfa");
    dictionary_mut(&mut dynamic, SOURCE_FORM).set("XFA", Object::string_literal("fixture"));
    let mut hierarchical = fixture(Form::Split, 180, "parent");
    dictionary_mut(&mut hierarchical, FIELD).set("FT", Object::Null);
    let mut malformed = fixture(Form::Split, 180, "malformed");
    dictionary_mut(&mut malformed, PAGE).remove(b"Annots");
    let mut incompatible = fixture(Form::Combined, 180, "incompatible");
    dictionary_mut(&mut incompatible, SOURCE_FORM).set("DA", Object::string_literal(b"/Helv 9 Tf 0 g".to_vec()));

    for (name, broken, code) in [
        ("signed.pdf", signed, "UNSUPPORTED_CAPABILITY"),
        ("certified.pdf", certified, "UNSUPPORTED_CAPABILITY"),
        ("dynamic.pdf", dynamic, "UNSUPPORTED_CAPABILITY"),
        ("hierarchical.pdf", hierarchical, "UNSUPPORTED_CAPABILITY"),
        ("incompatible.pdf", incompatible, "UNSUPPORTED_CAPABILITY"),
        ("malformed.pdf", malformed, "PDF_INVALID"),
    ] {
        let invalid = scratch.save(name, broken);
        let error = merge_files_to_path(&[&good, &invalid], &output, true, limits(), &AtomicBool::new(false)).unwrap_err();
        assert_eq!(error.code, code, "{error}");
        assert!(error.message.starts_with("input 1 AcroForm"), "{error}");
        assert_eq!(fs::read(&output).unwrap(), b"keep existing output");
        scratch.assert_no_staging();
    }
}

#[test]
fn form_fields_share_existing_object_and_byte_limits_and_cleanup_on_cancel() {
    let scratch = Scratch::new();
    let input = scratch.save("input.pdf", fixture(Form::Split, 180, "form"));
    let output = scratch.0.join("new.pdf");
    let cancel = AtomicBool::new(false);
    let mut bounds = limits();
    bounds.max_objects = 15;
    let err = merge_files_to_path(&[&input, &input], &output, false, bounds, &cancel).unwrap_err();
    assert_eq!(err.code, "INVALID_INPUT");
    assert!(err.message.contains("retained object count"), "{err}");
    assert!(!output.exists());
    scratch.assert_no_staging();

    bounds = limits();
    bounds.max_output_bytes = 900;
    let err = merge_files_to_path(&[&input], &output, false, bounds, &cancel).unwrap_err();
    assert_eq!(err.code, "INVALID_INPUT");
    assert!(err.message.contains("output resource limit"), "{err}");
    assert!(!output.exists());
    scratch.assert_no_staging();

    let input_list = vec![&input; 20_000];
    std::thread::scope(|scope| {
        let pending = scope.spawn(|| merge_files_to_path(&input_list, &output, false, limits(), &cancel));
        let deadline = Instant::now() + Duration::from_secs(5);
        while !scratch.has_staging() && !pending.is_finished() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(1));
        }
        let staging_created = scratch.has_staging();
        cancel.store(true, Ordering::Relaxed);
        assert!(staging_created, "cancellation must exercise a staging directory");
        assert_eq!(pending.join().unwrap().unwrap_err().code, "CANCELLED");
    });
    assert!(!output.exists());
    scratch.assert_no_staging();
}

fn qpdf(output: &Path, args: &[&str]) -> Vec<u8> {
    let mount = format!("{}:/scratch:ro", output.parent().unwrap().display());
    let run = Command::new("/usr/bin/docker").args([
        "run", "--rm", "--network", "none", "-v", &mount, "-w", "/scratch", "yampdf-toolbox", "qpdf",
    ]).args(args).arg(output.file_name().unwrap()).output().expect("run toolbox qpdf");
    assert!(run.status.success(), "qpdf {args:?}: {}", String::from_utf8_lossy(&run.stderr));
    run.stdout
}

#[test]
#[ignore = "requires the existing YamPdf Docker toolbox with qpdf"]
fn independent_qpdf_forms() {
    let scratch = Scratch::new();
    let output = ordered_fixture(&scratch);
    qpdf(&output, &["--check"]);
    let json: Value = serde_json::from_slice(&qpdf(&output, &["--json"])).unwrap();
    let pages = json["pages"].as_array().unwrap();
    assert_eq!(pages.len(), 4);
    let fields = json["acroform"]["fields"].as_array().unwrap();
    assert_eq!(fields.len(), 3);
    let objects = json["qpdf"][1].as_object().unwrap();
    let indirect = |reference: &str| &objects[&format!("obj:{reference}")]["value"];
    let trailer = &objects["trailer"]["value"];
    let root = indirect(trailer["/Root"].as_str().unwrap());
    assert_eq!(root["/AcroForm"]["/Fields"].as_array().unwrap().len(), 3);
    for (page, width) in pages.iter().zip([180, 230, 260, 180]) {
        let contents = indirect(page["object"].as_str().unwrap());
        assert_eq!(contents["/MediaBox"][2].as_i64().unwrap(), width);
        assert_eq!(contents["/CropBox"][2].as_i64().unwrap(), width - 10);
        assert_eq!(contents["/Rotate"].as_i64().unwrap(), 90);
    }
    for (index, (field, (page, marker))) in fields.iter().zip([
        (1, "first"), (3, "second"), (4, "first"),
    ]).enumerate() {
        assert_eq!(field["fullname"].as_str().unwrap(), format!("source-{page}-Étiquette"));
        assert_eq!(field["value"].as_str().unwrap(), format!("u:{marker}"));
        assert_eq!(field["pageposfrom1"].as_u64().unwrap(), page as u64);
        let page_ref = pages[page - 1]["object"].as_str().unwrap();
        let annotations = indirect(page_ref)["/Annots"].as_array().unwrap();
        let widget_ref = annotations[0].as_str().unwrap();
        let widget = indirect(widget_ref);
        assert_eq!(widget["/P"].as_str().unwrap(), page_ref);
        let registered = &root["/AcroForm"]["/Fields"][index];
        assert_eq!(widget.get("/Parent").and_then(Value::as_str).unwrap_or(widget_ref), registered.as_str().unwrap());
        assert_eq!(indirect(annotations[1].as_str().unwrap())["/Dest"][0].as_str().unwrap(), page_ref);
        assert_eq!(indirect(annotations[2].as_str().unwrap())["/A"]["/D"][0].as_str().unwrap(), page_ref);
    }
}
