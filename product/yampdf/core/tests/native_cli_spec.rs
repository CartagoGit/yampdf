//! Exercise the separately installed entry point from outside the checkout.
use std::{
    fs,
    path::Path,
    process::{Command, Output},
};

use serde_json::{json, Value};
use yampdf::io::process_guard::TempDir;

fn command(directory: &Path) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_yampdf"));
    command
        .current_dir(directory)
        .env("YAMPDF_HOME", directory.join("engine-home"))
        .env("YAMPDF_OFFLINE", "1")
        .env_remove("YAMPDF_CHROME")
        .env("YAMPDF_ENGINE", directory.join("missing-engine"));
    command
}

fn success_json(output: Output) -> Value {
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    serde_json::from_slice(&output.stdout).unwrap()
}

#[test]
fn normal_entry_point_has_standalone_help_version_and_diagnostics() {
    let dir = TempDir::create(&std::env::temp_dir(), "yampdf-native-cli-").unwrap();
    let help = command(dir.path()).output().unwrap();
    assert!(help.status.success());
    let help = String::from_utf8(help.stdout).unwrap();
    assert!(help.contains("Usage: yampdf <command>"));
    assert!(help.contains("render --input HTML"));
    let version = success_json(command(dir.path()).arg("--version").output().unwrap());
    assert_eq!(version["coreVersion"], env!("CARGO_PKG_VERSION"));
    assert_eq!(version["applications"], json!({ "native-cli": env!("CARGO_PKG_VERSION") }));
    assert_eq!(
        version["contractVersion"],
        yampdf::job_contract::CONTRACT_VERSION
    );

    let invalid = command(dir.path())
        .args([
            "render", "--input", "source.html", "--job", "job.json", "--output", "out.pdf",
        ])
        .output()
        .unwrap();
    assert_eq!(invalid.status.code(), Some(2));
    assert!(invalid.stdout.is_empty());
    let diagnostic: Value = serde_json::from_slice(&invalid.stderr).unwrap();
    assert_eq!(diagnostic["code"], "INVALID_INPUT");
    fs::write(
        dir.path().join("existing.pdf"),
        include_bytes!("fixtures/signatures/certification.pdf"),
    )
    .unwrap();
    let inspection = success_json(
        command(dir.path())
            .args(["inspect", "--input", "existing.pdf"])
            .output()
            .unwrap(),
    );
    assert_eq!(inspection["pages"], 1);
    assert!(!dir.path().join("out.pdf").exists());
    assert!(!dir.path().join("engine-home").exists());
}

#[test]
fn render_resolved_html_and_inspect_pdf_with_verified_engine() {
    let Some(engine) = std::env::var_os("YAMPDF_TEST_ENGINE") else {
        eprintln!("Set YAMPDF_TEST_ENGINE to the verified browser to exercise rendering.");
        return;
    };
    let dir = TempDir::create(&std::env::temp_dir(), "yampdf-native-render-").unwrap();
    fs::create_dir(dir.path().join("nested")).unwrap();
    fs::write(
        dir.path().join("nested/source.html"),
        "<link rel=\"stylesheet\" href=\"local.css\"><main>Native Cargo CLI proof</main>",
    )
    .unwrap();
    fs::write(
        dir.path().join("nested/local.css"),
        "@page { size: A5; }",
    )
    .unwrap();
    let render = success_json(
        command(dir.path())
            .env("YAMPDF_ENGINE", &engine)
            .args([
                "render", "--input", "nested/source.html", "--output", "out.pdf",
            ])
            .output()
            .unwrap(),
    );
    assert_eq!(
        render["byteLength"],
        fs::metadata(dir.path().join("out.pdf")).unwrap().len()
    );
    let inspect = success_json(
        command(dir.path())
            .args(["inspect", "--input", "out.pdf"])
            .output()
            .unwrap(),
    );
    assert_eq!(inspect["pages"], 1);
    let dimensions = &inspect["boxesMm"][0];
    assert!((dimensions["w"].as_f64().unwrap() - 148.0).abs() < 1.0);
    assert!((dimensions["h"].as_f64().unwrap() - 210.0).abs() < 1.0);
}
