//! The actual worker binary is invoked from a private ordinary consumer directory.
use std::{fs, io::Write, path::Path, process::{Command, Output, Stdio}};
use serde_json::{json, Value};
use yampdf::io::process_guard::TempDir;
use lopdf::{dictionary, Document, Object};

fn fixture() -> TempDir { TempDir::create(&std::env::temp_dir(), "yampdf-cli-proof-").unwrap() }
fn command(directory: &Path) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_yampdf-worker"));
    command.current_dir(directory).env("YAMPDF_HOME", directory.join("unused-engine-home"))
        .env("YAMPDF_OFFLINE", "1").env_remove("YAMPDF_CHROME").env("YAMPDF_ENGINE", directory.join("missing-engine"));
    command
}
fn cli(directory: &Path, args: &[&str]) -> Output { command(directory).arg("--cli").args(args).output().unwrap() }
fn success_json(output: Output) -> Value {
    assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
    serde_json::from_slice(&output.stdout).unwrap()
}
fn error(output: Output, code: &str) {
    assert!(!output.status.success());
    assert!(output.stdout.is_empty());
    let diagnostic: Value = serde_json::from_slice(&output.stderr).unwrap();
    assert_eq!(diagnostic["code"], code);
}
fn pdf(path: &Path) {
    let mut doc = Document::with_version("1.4");
    let pages = doc.new_object_id();
    let page = doc.add_object(dictionary! { "Type" => "Page", "Parent" => pages, "MediaBox" => vec![0.into(),0.into(),420.into(),595.into()] });
    doc.objects.insert(pages, Object::Dictionary(dictionary! { "Type" => "Pages", "Kids" => vec![page.into()], "Count" => 1 }));
    let catalog = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages });
    doc.trailer.set("Root", catalog);
    doc.save(path).unwrap();
}

#[test]
fn help_version_and_unchanged_no_argument_worker_protocol_are_inert() {
    let dir = fixture();
    let help = cli(dir.path(), &["--help"]);
    assert!(help.status.success());
    assert!(String::from_utf8_lossy(&help.stdout).contains("merge --job"));
    let version = success_json(cli(dir.path(), &["--version"]));
    assert_eq!(version["coreVersion"], env!("CARGO_PKG_VERSION"));
    assert_eq!(version["contractVersion"], yampdf::job_contract::CONTRACT_VERSION);
    assert!(!dir.path().join("unused-engine-home").exists());
    let mut worker = command(dir.path()).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
    worker.stdin.take().unwrap().write_all(b"{\"contractVersion\":0,\"operation\":\"capabilities\"}\n").unwrap();
    let frame = worker.wait_with_output().unwrap();
    assert!(frame.status.success());
    let expected = yampdf::worker_service::handle("{\"contractVersion\":0,\"operation\":\"capabilities\"}", None);
    assert_eq!(frame.stdout, expected);
}

#[test]
fn real_pdf_inspection_ordered_file_merge_and_exclusive_output() {
    let dir = fixture();
    pdf(&dir.path().join("one.pdf"));
    pdf(&dir.path().join("two.pdf"));
    let info = success_json(cli(dir.path(), &["inspect", "--input", "one.pdf", "--catalog"]));
    assert_eq!(info["pages"], 1);
    assert!(info["catalog"].is_object());
    let receipt = success_json(cli(dir.path(), &["merge", "--input", "one.pdf", "--input", "two.pdf", "--output", "merged.pdf"]));
    assert_eq!(receipt["pages"], 2);
    let target = dir.path().join("merged.pdf");
    let original = fs::read(&target).unwrap();
    assert_eq!(Document::load(&target).unwrap().get_pages().len(), 2);
    error(cli(dir.path(), &["merge", "--input", "one.pdf", "--output", "merged.pdf"]), "IO_ERROR");
    assert_eq!(fs::read(&target).unwrap(), original);
    fs::write(dir.path().join("merge.json"), json!({"contractVersion":0,"operation":"mergeFiles","filePaths":["one.pdf","two.pdf","one.pdf"]}).to_string()).unwrap();
    let result = success_json(cli(dir.path(), &["merge", "--job", "merge.json", "--output", "merged.pdf", "--overwrite"]));
    assert_eq!(result["pages"], 3);
    assert_eq!(Document::load(&target).unwrap().get_pages().len(), 3);
    assert!(!dir.path().join("unused-engine-home").exists());
    assert!(!fs::read_dir(dir.path()).unwrap().any(|entry| entry.unwrap().file_name().to_string_lossy().starts_with(".yampdf-")));
}

#[test]
fn malformed_commands_jobs_and_paths_fail_without_browser_or_output() {
    let dir = fixture();
    error(cli(dir.path(), &["render", "--job", "--output", "out.pdf"]), "INVALID_INPUT");
    error(cli(dir.path(), &["inspect", "--input", "."]), "INVALID_INPUT");
    error(cli(dir.path(), &["merge", "--input", "missing.pdf", "--output", "out.pdf"]), "IO_ERROR");
    error(cli(dir.path(), &["render", "--job", "missing.json", "--output", "out.pdf"]), "RESOURCE_MISSING");
    for (name, job) in [("wrong.json", json!({"contractVersion":0,"operation":"mergeFiles"})), ("override.json", json!({"contractVersion":0,"operation":"render","html":"<p>x</p>","outputPath":"other.pdf"})), ("version.json", json!({"contractVersion":999,"operation":"render","html":"<p>x</p>"}))] {
        fs::write(dir.path().join(name), job.to_string()).unwrap();
        error(cli(dir.path(), &["render", "--job", name, "--output", "out.pdf"]), "INVALID_INPUT");
    }
    assert!(!dir.path().join("out.pdf").exists());
    assert!(!dir.path().join("other.pdf").exists());
    assert!(!dir.path().join("unused-engine-home").exists());
}

#[test]
fn render_and_opted_in_file_repeat_with_verified_browser_when_configured() {
    let Some(engine) = std::env::var_os("YAMPDF_TEST_ENGINE") else { eprintln!("render proof requires YAMPDF_TEST_ENGINE"); return; };
    let dir = fixture();
    let resume = r#"<!doctype html><html lang="es"><meta charset="utf-8"><title>Currículum</title>
        <main><h1>Alex Marín</h1><p>alex.marin@example.com</p>
        <h2>Experiencia profesional</h2><p>Análisis de datos · 2022–2025</p>
        <h2>Formación</h2><p>Estadística</p></main></html>"#;
    fs::write(dir.path().join("render.json"), json!({"contractVersion":0,"operation":"render","html":resume,"size":"A5","network":false,"js":false}).to_string()).unwrap();
    let output = command(dir.path()).env("YAMPDF_ENGINE", &engine).args(["--cli","render","--job","render.json","--output","out.pdf"]).output().unwrap();
    let receipt = success_json(output);
    assert!(receipt["byteLength"].as_u64().unwrap() > 0);
    let info = success_json(cli(dir.path(), &["inspect","--input","out.pdf"]));
    assert_eq!(info["pages"], 1);
    let document = Document::load(dir.path().join("out.pdf")).unwrap();
    let catalog = document.catalog().unwrap();
    assert!(catalog.get(b"StructTreeRoot").is_ok(), "render must emit PDF structure");
    assert_eq!(catalog.get(b"Lang").unwrap().as_str().unwrap(), b"es");
    fs::write(dir.path().join("repeat.json"), json!({"contractVersion":0,"operation":"repeat","html":"<p>Native repeat</p>","size":"A5","repeat":{"count":3,"allowLargeOutput":true}}).to_string()).unwrap();
    let output = command(dir.path()).env("YAMPDF_ENGINE", &engine).args(["--cli","render","--job","repeat.json","--output","repeat.pdf"]).output().unwrap();
    let receipt = success_json(output);
    assert_eq!(receipt["pages"], 3);
    assert_eq!(Document::load(dir.path().join("repeat.pdf")).unwrap().get_pages().len(), 3);
    if let Ok(qpdf) = Command::new("qpdf").arg("--version").output() {
        assert!(qpdf.status.success());
        assert!(Command::new("qpdf").current_dir(dir.path()).args(["--check", "out.pdf"]).status().unwrap().success());
        assert!(Command::new("qpdf").current_dir(dir.path()).args(["--check", "repeat.pdf"]).status().unwrap().success());
    }
    if let Ok(text) = Command::new("pdftotext").current_dir(dir.path()).args(["out.pdf", "-"]).output() {
        assert!(text.status.success());
        let extracted = String::from_utf8(text.stdout).unwrap();
        let fields = ["Alex Marín", "alex.marin@example.com", "Experiencia profesional", "Análisis de datos", "Formación", "Estadística"];
        let positions = fields.map(|field| extracted.find(field).unwrap_or_else(|| panic!("missing {field} in {extracted}")));
        assert!(positions.windows(2).all(|pair| pair[0] < pair[1]), "unexpected reading order: {extracted}");
    }
}

#[cfg(unix)]
#[test]
fn cancelled_native_cli_terminates_owned_fake_browser_and_never_publishes() {
    use std::{os::unix::fs::PermissionsExt, thread, time::{Duration, Instant}};
    let dir = fixture();
    let fake = dir.path().join("browser");
    let marker = dir.path().join("browser.pid");
    fs::write(&fake, format!("#!/bin/sh\necho $$ > '{}'\nexec sleep 30\n", marker.display())).unwrap();
    fs::set_permissions(&fake, fs::Permissions::from_mode(0o700)).unwrap();
    fs::write(dir.path().join("render.json"), json!({"contractVersion":0,"operation":"render","html":"<p>Cancellation</p>"}).to_string()).unwrap();
    let mut child = command(dir.path()).env("YAMPDF_ENGINE", &fake).args(["--cli","render","--job","render.json","--output","out.pdf"]).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    while !marker.exists() && Instant::now() < deadline { thread::sleep(Duration::from_millis(10)); }
    if !marker.exists() { let _ = child.kill(); let _ = child.wait(); panic!("fake browser did not start"); }
    let pid: libc::pid_t = fs::read_to_string(&marker).unwrap().trim().parse().unwrap();
    // SAFETY: this is the exact child spawned immediately above.
    assert_eq!(unsafe { libc::kill(child.id() as libc::pid_t, libc::SIGTERM) }, 0);
    let deadline = Instant::now() + Duration::from_secs(5);
    while child.try_wait().unwrap().is_none() && Instant::now() < deadline { thread::sleep(Duration::from_millis(10)); }
    if child.try_wait().unwrap().is_none() { let _ = child.kill(); let _ = child.wait(); unsafe { libc::kill(pid, libc::SIGKILL); } panic!("CLI cancellation did not finish"); }
    let result = child.wait_with_output().unwrap();
    assert_eq!(result.status.code(), Some(130), "{}", String::from_utf8_lossy(&result.stderr));
    error(result, "CANCELLED");
    assert!(!dir.path().join("out.pdf").exists());
    // SAFETY: the PID identifies the test's owned browser leader.
    assert_ne!(unsafe { libc::kill(pid, 0) }, 0, "owned browser remained live");
}
