//! The contract's margin is applied — and MEASURED on the real PDF.
//!
//! `margin` was validated by the contract and then thrown away: `RenderJob`
//! had no `margin` field and the render set the four print margins to zero,
//! so a caller that asked for a 20mm margin got a document with no margin.
//! For a library whose value is physical precision, that is the worst kind
//! of defect: a silent one.
//!
//! The margin reached Chromium, but the promise was still broken: Chromium's
//! printToPDF margin parameters are IGNORED when the document declares its
//! own `@page` margin, and the margin was dropped entirely when the page
//! size came from the document's CSS. The margin is therefore applied to
//! the DOCUMENT (an injected `@page` rule), and this spec measures the
//! result on the PDF the core actually produced — the content's shift —
//! not on the options that reached Rust.
//!
//! cargo test --release --test render_margin_spec -- --test-threads=1
use lopdf::Document;
use yampdf::contract::job_contract::{margin_mm, validate_job, Job};
use yampdf::errors_constant::INVALID_INPUT;
use yampdf::planner_service::{execute, PlannerOptions};

/// The margin the job declares, in millimetres.
fn declared_margin(job_json: serde_json::Value) -> Option<f64> {
    let job = validate_job(&job_json).expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    margin_mm(&job).unwrap()
}

/// Render a job through the real core, against the provisioned engine.
fn render(job_json: serde_json::Value) -> Vec<u8> {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned");
        return Vec::new();
    }
    execute(&job_json, &PlannerOptions::default()).expect("the render must succeed")
}

/// The content's shift from the page's edge, in millimetres.
///
/// Chromium wraps the page's content in a placement matrix; the matrix's
/// translation is the margin the page really got. Measuring it is measuring
/// the PROMISE, not an option that reached Rust.
fn content_shift_mm(pdf: &[u8]) -> Option<f64> {
    let doc = Document::load_mem(pdf).expect("the rendered PDF must load");
    let page = *doc.get_pages().values().next()?;
    page_content_shift_mm(&doc, page)
}

fn page_content_shift_mm(doc: &Document, page: lopdf::ObjectId) -> Option<f64> {
    let operators = doc.get_page_content(page);
    let content = String::from_utf8_lossy(&operators);
    // Chromium's placement matrix is emitted at 96dpi. Its horizontal
    // translation is the measured space between page edge and content.
    for line in content.lines() {
        let Some(rest) = line.trim().strip_prefix("3.125 0 0 3.125 ") else { continue };
        let Some(tx) = rest.split_whitespace().next() else { continue };
        let Ok(tx) = tx.parse::<f64>() else { continue };
        return Some(tx / 3.125 / 96.0 * 25.4);
    }
    None
}

/// A document that declares its OWN page margin, the way a real template does.
const DOC_WITH_OWN_MARGIN: &str = r#"<style>@page{size:100mm 50mm;margin:0}</style><body style="margin:0"><h1 style="font-size:20pt">M</h1></body>"#;

#[test]
fn the_margin_is_stored_and_converted() {
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": "A4",
        "margin": "20mm",
    }))
    .expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    assert_eq!(margin_mm(&job).unwrap(), Some(20.0));

    // Without a margin there is no margin: the default is unchanged.
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": "A4",
    }))
    .expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    assert_eq!(margin_mm(&job).unwrap(), None);
}

/// The margin is converted with the SAME rules as the size, so the forms a
/// caller may write all mean the same thing: "20mm" and "2cm" are the same
/// margin.
#[test]
fn the_margin_is_converted_with_the_size_rules() {
    for (written, expected) in [
        ("20mm", 20.0),
        ("20mm ", 20.0),
        ("20.0mm", 20.0),
        ("2cm", 20.0),
        ("10pt", 25.4 / 72.0 * 10.0),
    ] {
        let job = validate_job(&serde_json::json!({
            "contractVersion": 0,
            "operation": "render",
            "html": "<p>x</p>",
            "size": "A4",
            "margin": written,
        }))
        .expect("the job is valid");
        let Job::Render(job) = job else { panic!("expected a render job") };
        let got = margin_mm(&job).unwrap().expect("the margin is present");
        assert!(
            (got - expected).abs() < 0.001,
            "the margin {written:?} must mean {expected}mm, got {got}"
        );
    }
}

/// A margin that does not fit the page is refused with a stable diagnostic:
/// Chromium would otherwise silently produce a document whose content does
/// not fit.
#[test]
fn a_margin_that_does_not_fit_the_page_is_refused() {
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": "A4",
        "margin": "200mm",
    }))
    .expect("the job itself is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    let e = match yampdf::render_service::render_options(&job) {
        Ok(_) => panic!("a margin that does not fit the page must be refused"),
        Err(e) => e,
    };
    assert_eq!(e.code, INVALID_INPUT);
    assert!(
        e.message.contains("does not fit"),
        "the error must name the cause: {}",
        e.message
    );
}

/// The render options carry the margin in millimetres, so the renderer
/// applies the declared value rather than a hard-coded zero.
#[test]
fn the_render_options_carry_the_margin() {
    let job = validate_job(&serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": ["100mm", "50mm"],
        "margin": "5mm",
    }))
    .expect("the job is valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    let opts = yampdf::render_service::render_options(&job).expect("the options are valid");
    assert_eq!(opts.margin_mm, Some(5.0));
    assert_eq!(opts.size_mm, Some([100.0, 50.0]));
}

/// The margin reaches the DOCUMENT, measured on the real PDF.
#[test]
fn the_margin_is_measured_on_the_rendered_pdf() {
    let job = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": DOC_WITH_OWN_MARGIN,
        "size": ["100mm", "50mm"],
        "margin": "5mm",
    });
    let declared = declared_margin(job.clone()).expect("the margin is declared");
    let pdf = render(job);
    if pdf.is_empty() {
        return; // no engine: the case is proven by the others
    }
    let shift = content_shift_mm(&pdf).expect("the rendered PDF must place the content");
    assert!(
        (shift - declared).abs() < 0.3,
        "the content must start {declared}mm from the edge, it starts at {shift}mm"
    );
}

/// The contract's margin wins over the DOCUMENT's own page margin.
///
/// This is the case that was broken: Chromium ignored the printToPDF margin
/// because the document declared its own, so the contract's margin was a
/// silent lie.
#[test]
fn the_contract_margin_wins_over_the_documents_own_margin() {
    let job = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": DOC_WITH_OWN_MARGIN,
        "size": ["100mm", "50mm"],
        "margin": "5mm",
    });
    let pdf = render(job);
    if pdf.is_empty() {
        return;
    }
    let shift = content_shift_mm(&pdf).expect("the rendered PDF must place the content");
    assert!(
        (shift - 5.0).abs() < 0.3,
        "the contract's margin must win over the document's own page margin, the content starts at {shift}mm"
    );
}

/// The margin is applied when the page SIZE comes from the document's CSS:
/// that path used to drop it entirely.
#[test]
fn the_margin_is_applied_when_the_size_comes_from_the_css() {
    let job = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": DOC_WITH_OWN_MARGIN,
        "size": "css",
        "margin": "5mm",
    });
    let pdf = render(job);
    if pdf.is_empty() {
        return;
    }
    let shift = content_shift_mm(&pdf).expect("the rendered PDF must place the content");
    assert!(
        (shift - 5.0).abs() < 0.3,
        "a CSS-sized page must still get the contract's margin, the content starts at {shift}mm"
    );
}

const TEMPLATE_WITH_TWO_PAGES: &str = r#"
<style>@page{size:150mm 90mm;margin:12mm}body,p{margin:0}</style>
<p>first</p><p style="break-before:page">second</p>
"#;

fn template_job(margin: Option<&str>) -> serde_json::Value {
    let mut job = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": TEMPLATE_WITH_TWO_PAGES,
        "size": ["100mm", "60mm"],
        "enginePolicy": "offline",
    });
    if let Some(margin) = margin {
        job["margin"] = serde_json::json!(margin);
    }
    job
}

fn assert_page_geometry(pdf: &[u8], expected_margins: &[f64]) {
    let document = Document::load_mem(pdf).expect("the rendered PDF must load");
    let info = yampdf::pdf::pdf_service::inspect(pdf, "margin proof").unwrap();
    assert_eq!(info.pages, expected_margins.len());
    for (((number, page), (width, height)), expected) in document
        .get_pages()
        .into_iter()
        .zip(info.boxes_mm)
        .zip(expected_margins)
    {
        assert!((width - 100.0).abs() < 0.3 && (height - 60.0).abs() < 0.3,
            "page {number} should keep the API size, got {width:.3} × {height:.3} mm");
        let margin = page_content_shift_mm(&document, page).expect("the page must place the content");
        eprintln!("page {number}: {width:.3} × {height:.3} mm, left margin {margin:.3} mm");
        assert!(
            (margin - expected).abs() < 0.3,
            "page {number} should start at {expected} mm, it starts at {margin:.3} mm",
        );
    }
}

#[test]
fn explicit_size_preserves_or_overrides_the_template_margin_on_each_page() {
    for (margin, expected) in [(None, 12.0), (Some("0mm"), 0.0), (Some("5mm"), 5.0)] {
        let pdf = render(template_job(margin));
        if pdf.is_empty() { return; }
        assert_page_geometry(&pdf, &[expected, expected]);
    }
}

#[test]
fn explicit_margins_win_over_important_page_rules_on_the_printed_pdf() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned");
        return;
    }
    let mut documents = Vec::new();
    for (selector, layer, separate) in [
        ("", false, false),
        (":first", false, false),
        ("ticket", false, false),
        ("", true, false),
        ("", false, true),
    ] {
        let page = format!("@page {selector} {{size:100mm 60mm;margin:12mm !important}}");
        let page = if layer { format!("@layer paper {{{page}}}") } else { page };
        let named = if selector == "ticket" { "body{page:ticket}" } else { "" };
        let css = format!("body,p{{margin:0}}{named}{page}");
        let mut job = template_job(Some("5mm"));
        if separate {
            job["styles"] = serde_json::json!([{"type":"css", "content":css}]);
            job["html"] = serde_json::json!("<p>separate stylesheet</p>");
        } else {
            job["html"] = serde_json::json!(format!("<style>{css}</style><body><p>inline</p></body>"));
        }
        // Keep the author's size when CSS owns the paper.
        job["size"] = serde_json::json!("css");
        documents.push(job);
    }
    let mut inherited = documents[0].clone();
    inherited.as_object_mut().unwrap().remove("margin");
    documents.push(inherited);
    let root = yampdf::io::process_guard::TempDir::create(
        &std::env::temp_dir(), "yampdf-margin-import-",
    ).unwrap();
    std::fs::write(root.path().join("entry.css"), "@import './paper.css';").unwrap();
    std::fs::write(
        root.path().join("paper.css"),
        "body,p{margin:0}@page{size:100mm 60mm;margin:12mm!important}",
    ).unwrap();
    for margin in [None, Some("5mm")] {
        let mut job = template_job(margin);
        job["baseDir"] = serde_json::json!(root.path());
        job["html"] = serde_json::json!(
            "<!doctype html><link rel=stylesheet href=entry.css><p>linked stylesheet</p>"
        );
        job["size"] = serde_json::json!("css");
        documents.push(job);
    }
    let pdf = render(serde_json::json!({
        "contractVersion": 0, "operation": "renderBatch",
        "enginePolicy": "offline", "documents": documents,
    }));
    assert!(!pdf.is_empty(), "the provisioned engine must produce a PDF");
    assert_page_geometry(&pdf, &[5.0, 5.0, 5.0, 5.0, 5.0, 12.0, 12.0, 5.0]);
}

#[test]
fn a_batch_keeps_each_documents_margin() {
    let pdf = render(serde_json::json!({
        "contractVersion": 0,
        "operation": "renderBatch",
        "enginePolicy": "offline",
        "documents": [template_job(None), template_job(Some("0mm")), template_job(Some("5mm"))],
    }));
    if pdf.is_empty() { return; }
    assert_page_geometry(&pdf, &[12.0, 12.0, 0.0, 0.0, 5.0, 5.0]);
}

#[test]
fn repeat_preserves_template_geometry_and_unstyled_pages_keep_zero_margin() {
    let mut repeated = template_job(None);
    repeated["operation"] = serde_json::json!("repeat");
    repeated["repeat"] = serde_json::json!({"count": 2});
    let pdf = render(repeated);
    if pdf.is_empty() { return; }
    assert_page_geometry(&pdf, &[12.0, 12.0, 12.0, 12.0]);

    let mut unstyled = template_job(None);
    unstyled["html"] = serde_json::json!("<body style=margin:0><p style=margin:0>unstyled</p>");
    let pdf = render(unstyled);
    assert_page_geometry(&pdf, &[0.0]);
}

#[test]
fn static_css_label_retains_the_requested_physical_sheet() {
    let pdf = render(serde_json::json!({
        "contractVersion": 0, "operation": "render", "size": "css",
        "html": "<main>Etiqueta de envío</main>",
        "styles": [{"type":"css", "content":"@page {size:100mm 60mm;margin:4mm}"}],
        "network": false
    }));
    if pdf.is_empty() { return; }
    let doc = Document::load_mem(&pdf).unwrap();
    let pages = doc.get_pages();
    assert_eq!(pages.len(), 1);
    let page = doc.get_dictionary(pages[&1]).unwrap();
    let media = page.get(b"MediaBox").unwrap().as_array().unwrap();
    for (coordinate, mm) in media.iter().zip([0.0, 0.0, 100.0, 60.0]) {
        let points = coordinate.as_float_f64().unwrap();
        assert!((points - mm * 72.0 / 25.4).abs() <= 0.5, "{mm} mm printed as {points} pt");
    }
}

#[test]
fn css_sheet_correction_leaves_printed_marks_and_conditional_rules_alone() {
    fn sheet(css: &str) -> Option<(Vec<f64>, Vec<u8>)> {
        let pdf = render(serde_json::json!({
            "contractVersion": 0, "operation": "render", "size": "css",
            "html": "<main>Etiqueta de envío</main>",
            "styles": [{"type":"css", "content":css}],
        }));
        if pdf.is_empty() { return None; }
        let doc = Document::load_mem(&pdf).unwrap();
        let id = doc.get_pages()[&1];
        let media = doc.get_dictionary(id).unwrap().get(b"MediaBox").unwrap().as_array().unwrap();
        let edges = media.iter().map(|edge| edge.as_float_f64().unwrap()).collect();
        Some((edges, doc.get_page_content(id)))
    }

    let css = "@page {size:100mm 60mm;margin:4mm}";
    let Some((corrected, marks)) = sheet(css) else { return };
    let (conditional, original) = sheet(&format!("@media print {{ {css} }}")).unwrap();
    assert!(!marks.is_empty());
    assert_eq!(marks, original, "the print stream must not be scaled or repositioned");
    assert!(corrected[2] >= conditional[2]);
    for extra in ["@page other {size:80mm 50mm}", "@page :left {size:80mm 50mm}", css] {
        let (ambiguous, _) = sheet(&format!("{css} {extra}")).unwrap();
        assert_eq!(ambiguous, conditional, "unsupported cascade: {extra}");
    }
}
