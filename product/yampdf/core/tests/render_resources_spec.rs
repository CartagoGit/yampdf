//! The document's relative resources resolve against ITS OWN directory.
//!
//! The HTML is staged into a temporary directory and navigated there, so
//! Chromium resolved every relative reference against the TEMPORARY
//! directory: `<img src="./images/logo.png">` looked for the image next to
//! a file that does not exist, and the image silently disappeared.
//!
//! The staged document now carries a `<base href>` pointing at the
//! directory the document came from, injected before any relative
//! reference, so the resolution is the document's own.
//!
//! cargo test --release --test render_resources_spec -- --test-threads=1
use std::fs;
use std::path::{Path, PathBuf};

use base64::Engine as _;
use yampdf::contract::job_contract::{validate_job, Job, RenderJob};
use yampdf::io::process_guard::TempDir;
use yampdf::planner_service::{execute, PlannerOptions};
use yampdf::render_service::stage_html;

/// A 1x1 PNG (the smallest image a browser will really load).
const PNG_1PX: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const RED_PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
const BLUE_PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC";
const GREEN_PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC";

// Generated synthetic TrueType font. Its single glyph, A, is a triangle.
// The unique PostScript name proves that the physical fixture was embedded.
const ORIGIN_FONT_BASE64: &str = concat!(
    "AAEAAAAKAIAAAwAgT1MvMkUhRDUAAAEoAAAAYGNtYXAADACUAAABkAAAADRnbHlm4iQHMwAAAcwA",
    "AAAYaGVhZPa+B7AAAACsAAAANmhoZWEFegHiAAAA5AAAACRobXR4AqgAAAAAAYgAAAAGbG9jYQAM",
    "AAAAAAHEAAAABm1heHAABAAFAAABCAAAACBuYW1ll8Kh6wAAAeQAAAE1cG9zdAAoAAAAAAMcAAAA",
    "JgABAAAAAQAAKUCsOl8PPPUAAwPoAAAAAMqn4gAAAAAAyqfiAABQAAACCALQAAAAAwACAAAAAAAA",
    "AAEAAAMg/zgAAAJYAFAAUAIIAAEAAAAAAAAAAAAAAAAAAAABAAEAAAACAAMAAQAAAAAAAgAAAAAA",
    "AAAAAAAAAAAAAAAAAwJYAZAABQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB",
    "AAAAAAAAAAAAAAAAPz8/PwAAAEEAQQMg/zgAAAMgAMgAAAAAAAAAAAAAAAAAAAAgAAACWAAAAFAA",
    "AAAAAAIAAAADAAAAFAADAAEAAAAUAAQAIAAAAAQABAABAAAAQf//AAAAQf///8AAAQAAAAAAAAAA",
    "AAwAAAABAFAAAAIIAtAAAgAAMyEDUAG43ALQAAAAAAgAZgABAAAAAAABABAAAAABAAAAAAACAAcA",
    "EAABAAAAAAAEABgAFwABAAAAAAAGABYALwADAAEECQABACAARQADAAEECQACAA4AZQADAAEECQAE",
    "ADAAcwADAAEECQAGACwAo0gwMSBPcmlnaW4gUHJvb2ZSZWd1bGFySDAxIE9yaWdpbiBQcm9vZiBS",
    "ZWd1bGFySDAxT3JpZ2luUHJvb2YtUmVndWxhcgBIADAAMQAgAE8AcgBpAGcAaQBuACAAUAByAG8A",
    "bwBmAFIAZQBnAHUAbABhAHIASAAwADEAIABPAHIAaQBnAGkAbgAgAFAAcgBvAG8AZgAgAFIAZQBn",
    "AHUAbABhAHIASAAwADEATwByAGkAZwBpAG4AUAByAG8AbwBmAC0AUgBlAGcAdQBsAGEAcgAAAAAC",
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAkAAA=",
);

fn temp_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "yampdf-resources-{tag}-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

/// A document with a sibling image, in the document's own directory.
fn document_with_sibling_image(dir: &Path) -> PathBuf {
    fs::create_dir_all(dir.join("images")).unwrap();
    fs::write(
        dir.join("images/logo.png"),
        base64::engine::general_purpose::STANDARD.decode(PNG_1PX).unwrap(),
    )
    .unwrap();
    let html = dir.join("doc.html");
    fs::write(
        &html,
        "<!DOCTYPE html><html><head><style>@page{size:60mm 40mm;margin:0}</style></head>\
         <body style=\"margin:0\"><img src=\"./images/logo.png\" width=\"20\" height=\"20\"></body></html>",
    )
    .unwrap();
    html
}

/// The staged document's text.
fn staged_html(job_json: serde_json::Value) -> String {
    let job = validate_job(&job_json).expect("the job is valid");
    let yampdf::contract::job_contract::Job::Render(job) = job else {
        panic!("expected a render job")
    };
    let staging = std::env::temp_dir().join(format!(
        "yampdf-staging-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&staging).unwrap();
    let path = stage_html(&job, &staging).expect("the document must be staged");
    let text = fs::read_to_string(&path).expect("the staged document must be readable");
    let _ = fs::remove_dir_all(&staging);
    text
}

/// The base URL the staged document declares, if any.
fn base_href(html: &str) -> Option<String> {
    let start = html.find("<base href=\"")? + "<base href=\"".len();
    let rest = &html[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

#[test]
fn the_staged_document_declares_the_documents_own_directory() {
    let dir = temp_dir("base");
    let html = document_with_sibling_image(&dir);
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": html.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    }));
    let base = base_href(&staged).expect("the staged document must declare a base URL");
    assert!(
        base.starts_with("file://"),
        "the base URL must be a file URL: {base}"
    );
    assert!(
        base.contains("yampdf-resources-base-"),
        "the base URL must point at the document's own directory: {base}"
    );
    // The tag comes FIRST, so it governs the references that follow.
    let head = staged.find("<head>").expect("the document must have a head");
    let base_at = staged.find("<base ").expect("the base tag must be present");
    assert!(
        base_at > head && base_at - head < 40,
        "the base tag must come right after the head, so it governs every reference: {staged}"
    );
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn the_base_url_is_percent_encoded() {
    // A directory with a space in its name must not produce a malformed
    // URL: the browser would resolve it against the wrong base.
    let dir = temp_dir("with space");
    let html = document_with_sibling_image(&dir);
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": html.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    }));
    let base = base_href(&staged).expect("the staged document must declare a base URL");
    assert!(
        !base.contains(' '),
        "the base URL must be percent-encoded: {base}"
    );
    assert!(
        base.contains("%20"),
        "the space must be encoded as %20: {base}"
    );
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn an_inline_document_uses_the_declared_base_directory() {
    let dir = temp_dir("inline");
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<html><head></head><body><img src=\"./logo.png\"></body></html>",
        "baseDir": dir.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    }));
    let base = base_href(&staged).expect("an inline document with a baseDir must declare a base URL");
    assert!(base.starts_with("file://"), "the base URL must be a file URL: {base}");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_document_without_an_origin_gets_no_base_url() {
    // Nothing is invented: without a known origin there is no base to
    // declare, and the current behaviour is kept.
    let staged = staged_html(serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<html><head></head><body><p>no origin</p></body></html>",
        "size": ["60mm", "40mm"],
    }));
    assert!(
        base_href(&staged).is_none(),
        "a document without an origin must not get a base URL: {staged}"
    );
}

#[test]
fn the_rendered_pdf_contains_the_documents_own_image() {
    // The end-to-end proof: the image the document references is IN the
    // PDF. Before the fix the relative reference resolved against the
    // temporary directory and the image was simply missing.
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned");
        return;
    }
    let dir = temp_dir("render");
    let html = document_with_sibling_image(&dir);
    let job = serde_json::json!({
        "contractVersion": 0,
        "operation": "render",
        "htmlFile": html.to_str().unwrap(),
        "size": ["60mm", "40mm"],
    });
    let pdf = execute(&job, &PlannerOptions::default()).expect("the render must succeed");
    let doc = lopdf::Document::load_mem(&pdf).expect("the rendered PDF must load");
    let mut sizes = Vec::new();
    for (_id, obj) in doc.objects.iter() {
        let Ok(stream) = obj.as_stream() else { continue };
        let Ok(subtype) = stream.dict.get(b"Subtype").and_then(|o| o.as_name()) else {
            continue;
        };
        if subtype == b"Image" {
            let w = stream.dict.get(b"Width").ok().and_then(|v| v.as_i64().ok()).unwrap_or(-1);
            let h = stream.dict.get(b"Height").ok().and_then(|v| v.as_i64().ok()).unwrap_or(-1);
            sizes.push((w, h));
        }
    }
    // The image must be THE DOCUMENT'S OWN: the source is a 1x1 PNG. A
    // missing image is not a missing object — Chromium draws its
    // broken-image PLACEHOLDER, which is 14x16. So the dimensions are what
    // tell the real image from the placeholder.
    assert!(
        sizes.iter().any(|(w, h)| *w == 1 && *h == 1),
        "the document's own 1x1 image must be in the rendered PDF, found {sizes:?}"
    );
    assert!(
        !sizes.iter().any(|(w, h)| *w == 14 && *h == 16),
        "the broken-image placeholder must not be in the PDF: {sizes:?}"
    );
    let _ = fs::remove_dir_all(&dir);
}

fn render_job(input: &serde_json::Value) -> RenderJob {
    let Job::Render(job) = validate_job(input).expect("a valid render job") else {
        panic!("expected a render job");
    };
    job
}

#[test]
fn stylesheet_snapshots_keep_exact_tokens_order_and_preflight_diagnostics() {
    use serde_json::json;

    let root = TempDir::create(&std::env::temp_dir(), "yampdf-css-input-spec-").unwrap();
    let staging = TempDir::create(&std::env::temp_dir(), "yampdf-css-stage-spec-").unwrap();
    let origin = root.path().join("sheet folder");
    fs::create_dir(&origin).unwrap();
    let file = origin.join("style.css");
    let css = r#"@import /* before */ './nested file.css' print;
/* url(ignored.png) */
.tile {
  content: "url(ignored.png)";
  background-image: URL(./escaped\ image.png), image-set("plain.png" 1x, url("data:image/png;base64,abc") 2x);
  filter: url(#mask);
  cursor: url(https://example.invalid/icon.png), auto;
}"#;
    fs::write(&file, css).unwrap();
    let mut input = json!({
        "contractVersion": 0, "operation": "render", "html": "<p>CSS</p>",
        "baseDir": root.path(), "size": ["60mm", "40mm"],
        "styles": [
            {"type": "css", "content": ".before { color: red }"},
            {"type": "css", "file": "sheet folder/style.css"},
            {"type": "css", "content": ".after { color: blue }"}
        ],
    });
    let dir = staging.path().to_path_buf();
    let html_path = stage_html(&render_job(&input), &dir).expect("stage stylesheet");
    let html = fs::read_to_string(html_path).unwrap();
    let start = html.find("<link rel=\"stylesheet\" href=\"").unwrap();
    assert!(html.find(".before").unwrap() < start);
    assert!(start < html.find(".after").unwrap());
    let href = html[start..].split('"').nth(3).unwrap();
    let path = url::Url::parse(href).unwrap().to_file_path().unwrap();
    assert!(path.starts_with(&dir));
    assert_ne!(path, file);
    fs::write(&file, ".changed { color: black }").unwrap();
    let snapshot = fs::read_to_string(&path).unwrap();
    let source = url::Url::from_directory_path(&origin).unwrap();
    let asset = |name| source.join(name).unwrap().to_string();
    assert!(snapshot.contains(&format!("@import /* before */ \"{}\" print;", asset("nested file.css"))));
    assert!(snapshot.contains("/* url(ignored.png) */"));
    assert!(snapshot.contains("content: \"url(ignored.png)\";"));
    assert!(snapshot.contains(&format!("url(\"{}\")", asset("escaped image.png"))));
    assert!(snapshot.contains(&format!("image-set(\"{}\" 1x, url(\"data:image/png;base64,abc\")", asset("plain.png"))));
    assert!(snapshot.contains("filter: url(#mask);"));
    assert!(snapshot.contains("url(https://example.invalid/icon.png)"));
    assert!(!snapshot.contains(".changed"));

    input["styles"].as_array_mut().unwrap().push(json!({"type": "css", "file": "missing.css"}));
    let count = fs::read_dir(&dir).unwrap().count();
    let error = stage_html(&render_job(&input), &dir).expect_err("missing CSS must be reported before Chrome");
    assert_eq!(error.code, "RESOURCE_MISSING");
    assert!(error.message.contains("missing.css"));
    assert_eq!(fs::read_dir(&dir).unwrap().count(), count, "failed staging leaves no new files");
}

#[test]
fn ordered_external_styles_load_their_images_imports_and_a_local_font() {
    let Some(engine) = yampdf::engine_service::resolve_engine() else {
        eprintln!("SKIP: no approved engine provisioned");
        return;
    };
    let root = TempDir::create(&std::env::temp_dir(), "yampdf-css-render-spec-").unwrap();
    for subdir in ["first/nested", "second", "document"] {
        fs::create_dir_all(root.path().join(subdir)).unwrap();
    }
    let decode = |value| base64::engine::general_purpose::STANDARD.decode(value).unwrap();
    fs::write(root.path().join("first/nested/same.png"), decode(RED_PNG)).unwrap();
    fs::write(root.path().join("second/same.png"), decode(BLUE_PNG)).unwrap();
    fs::write(root.path().join("document/doc.png"), decode(GREEN_PNG)).unwrap();
    fs::write(root.path().join("first/nested/proof.ttf"), decode(ORIGIN_FONT_BASE64)).unwrap();
    fs::write(root.path().join("first/entry.css"), "@import './nested/theme.css';").unwrap();
    fs::write(
        root.path().join("first/nested/theme.css"),
        "@font-face{font-family:OriginProof;src:url('./proof.ttf')}p{font:12px OriginProof,serif}\n\
         .first{background-image:url('./same.png')} .second{background-image:url('./same.png')}",
    ).unwrap();
    fs::write(
        root.path().join("second/entry.css"),
        ".second{background-image:url(./same.png)}",
    ).unwrap();
    let document = root.path().join("document/index.html");
    fs::write(&document, "<div class='row'><div class='tile first'></div><div class='tile second'></div><div class='tile local'></div></div><p>A</p>").unwrap();
    let input = serde_json::json!({
        "contractVersion": 0, "operation": "render", "htmlFile": document,
        "baseDir": root.path(), "size": ["40mm", "24mm"], "network": false,
        "imageOptimization": {"mode": "none"},
        "styles": [
            {"type": "css", "file": "first/entry.css"},
            {"type": "css", "file": "second/entry.css"},
            {"type": "css", "content": "body{margin:0}.row{display:flex}.tile{width:24px;height:24px;background-size:cover}.local{background-image:url('./doc.png')}"}
        ],
    });
    eprintln!("H01 external stylesheet render with {}", engine.display());
    let pdf = execute(&input, &PlannerOptions::default()).expect("real stylesheet render");
    let output = lopdf::Document::load_mem(&pdf).unwrap();
    let pixels = embedded_image_pixels(&output);
    for color in [vec![255, 0, 0], vec![0, 0, 255], vec![0, 255, 0]] {
        assert!(pixels.contains(&color), "missing distinct CSS source color {color:?}: {pixels:?}");
    }
    assert!(output.objects.values().filter_map(|object| object.as_dict().ok()).any(|dict| {
        dict.get(b"FontName").and_then(lopdf::Object::as_name).is_ok_and(|name| name.ends_with(b"H01OriginProof-Regular"))
            && dict.get(b"FontFile2").and_then(|object| output.dereference(object)).is_ok_and(|(_, object)| object.as_stream().is_ok())
    }), "the nested stylesheet's physical font must be embedded");
}


fn embedded_image_pixels(document: &lopdf::Document) -> Vec<Vec<u8>> {
    document.objects.values()
        .filter_map(|object| object.as_stream().ok())
        .filter(|stream| stream.dict.get(b"Subtype").and_then(lopdf::Object::as_name).ok() == Some(b"Image"))
        .filter_map(|stream| stream.decompressed_content().ok())
        .collect()
}

#[test]
fn custom_property_resources_resolve_against_the_consuming_stylesheet() {
    let Some(engine) = yampdf::engine_service::resolve_engine() else {
        eprintln!("SKIP: no approved engine provisioned");
        return;
    };
    let root = TempDir::create(&std::env::temp_dir(), "yampdf-css-variable-spec-").unwrap();
    for (directory, image) in [("declaration", RED_PNG), ("document", BLUE_PNG), ("consumer", GREEN_PNG)] {
        let origin = root.path().join(directory);
        fs::create_dir(&origin).unwrap();
        fs::write(origin.join("logo.png"), base64::engine::general_purpose::STANDARD.decode(image).unwrap()).unwrap();
    }
    fs::write(
        root.path().join("declaration/style.css"),
        ":root{--logo:url(logo.png)}.same{background-image:var(--logo)}",
    ).unwrap();
    fs::write(root.path().join("consumer/style.css"), ".external{background-image:var(--logo)}").unwrap();
    fs::write(
        root.path().join("declaration/image-set.css"),
        r#":root{--logo:image-set("logo.png" 1x)}"#,
    ).unwrap();
    fs::write(
        root.path().join("declaration/registered.css"),
        r#"@property --logo{syntax:"<url>";inherits:true;initial-value:url("logo.png")}:root{--logo:url("logo.png")}"#,
    ).unwrap();
    // Give each consumer its own document so Chromium evaluates the variable
    // in isolation. A shared document can reuse the first computed URL.
    let cases = [
        ("same", "same", "style", [255, 0, 0]),
        ("inline", "inline", "style", [0, 0, 255]),
        ("external", "external", "style", [0, 255, 0]),
        ("image-set", "inline", "image-set", [0, 0, 255]),
        ("registered", "inline", "registered", [255, 0, 0]),
    ];
    let documents = cases.map(|(name, consumer, sheet, _)| {
        let document = root.path().join("document").join(format!("{name}.html"));
        fs::write(&document, format!("<div class='{consumer}'></div>")).unwrap();
        serde_json::json!({
            "htmlFile": document, "baseDir": root.path(), "size": ["40mm", "32mm"], "network": false,
            "imageOptimization": {"mode": "none"},
            "styles": [
                {"type": "css", "file": format!("declaration/{sheet}.css")},
                {"type": "css", "file": "consumer/style.css"},
                {"type": "css", "content": "body{margin:0}div{width:24px;height:24px;background-size:cover}.inline{background-image:var(--logo)}"}
            ],
        })
    });
    let input = serde_json::json!({"contractVersion": 0, "operation": "renderBatch", "documents": documents});
    eprintln!("CSS custom property origins with {}", engine.display());
    let pdf = execute(&input, &PlannerOptions::default()).expect("render CSS variable resources");
    let output = lopdf::Document::load_mem(&pdf).unwrap();
    let pages = output.get_pages();
    assert_eq!(pages.len(), cases.len());
    for (page_id, (name, _, _, expected)) in pages.into_values().zip(cases) {
        let (direct, ids) = output.get_page_resources(page_id).unwrap();
        let resources = direct.or_else(|| ids.first().and_then(|id| output.get_dictionary(*id).ok())).unwrap();
        let objects = resources.get_deref(b"XObject", &output).unwrap().as_dict().unwrap();
        let pixels = objects.iter()
            .filter_map(|(_, object)| output.dereference(object).ok()?.1.as_stream().ok())
            .filter(|stream| stream.dict.get(b"Subtype").and_then(lopdf::Object::as_name).ok() == Some(b"Image"))
            .map(|stream| stream.decompressed_content().unwrap())
            .collect::<Vec<_>>();
        assert_eq!(pixels, [expected.to_vec()], "wrong stylesheet origin for {name}");
    }
}
