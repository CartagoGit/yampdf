use serde_json::Value;
use std::{env, fs, path::PathBuf};

fn main() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let manifest_path = manifest_dir.join("toolchain/chrome-headless-shell.json");
    println!("cargo:rerun-if-changed={}", manifest_path.display());
    let manifest: Value = serde_json::from_slice(&fs::read(manifest_path).expect("read engine manifest"))
        .expect("parse engine manifest");
    let os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap_or_default();
    let target_env = env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();
    let key = match (os.as_str(), arch.as_str(), target_env.as_str()) {
        ("linux", "x86_64", "gnu") => Some("linux-x64-glibc"),
        ("linux", "aarch64", "gnu") => Some("linux-arm64-glibc"),
        ("macos", "aarch64", _) => Some("macos-arm64"),
        ("macos", "x86_64", _) => Some("macos-x64"),
        ("windows", "x86_64", _) => Some("windows-x64"),
        _ => None,
    };
    let target = key.map(|key| manifest["targets"].get(key).expect("managed engine target record"));
    let string = |v: &Value, k: &str| v[k].as_str().unwrap_or("").to_owned();
    let version = string(&manifest, "version");
    let sha256 = target.map(|v| string(v, "sha256")).unwrap_or_default();
    let url = target.map(|v| string(v, "url")).unwrap_or_default();
    let archive_root = target.map(|v| string(v, "archiveRoot")).unwrap_or_default();
    let executable = target.map(|v| string(v, "executable")).unwrap_or_default();
    let max_bytes = manifest["maxArchiveBytes"].as_u64().expect("archive size cap");
    let revoked = manifest["revoked"]
        .as_array()
        .expect("revoked versions")
        .iter()
        .map(|value| value.as_str().expect("revoked version"))
        .collect::<Vec<_>>();
    let generated = format!(
        "pub const ENGINE_VERSION: &str = {version:?};\npub const ENGINE_SHA256: &str = {sha256:?};\npub const ENGINE_URL: &str = {url:?};\npub const ENGINE_ARCHIVE_ROOT: &str = {archive_root:?};\npub const ENGINE_EXECUTABLE: &str = {executable:?};\npub const ENGINE_MAX_BYTES: u64 = {max_bytes};\npub const ENGINE_TARGET_SUPPORTED: bool = {};\npub const ENGINE_REVOKED: &[&str] = &{revoked:?};\nconst ENGINE_TARGET_KEY: Option<&str> = {key:?};\n",
        target.is_some()
    );
    fs::write(out_dir.join("engine_pin.rs"), generated).expect("write generated engine pin");

    let schema_path = manifest_dir.join("contract/job.schema.json");
    println!("cargo:rerun-if-changed={}", schema_path.display());
    let schema: Value = serde_json::from_slice(&fs::read(schema_path).expect("read job schema"))
        .expect("parse job schema");
    let limit = schema["definitions"]["defaultRepeatCount"]["maximum"]
        .as_u64()
        .expect("job schema specifies the repeat count maximum");
    let source_box_runs = schema["x-yampdf-file-repeat-limits"]["sourceBoxRuns"]
        .as_u64()
        .expect("job schema specifies the source box run maximum");
    fs::write(
        out_dir.join("repeat_limit.rs"),
        format!("pub(crate) const REPEAT_PAGE_LIMIT: usize = {limit};\npub(crate) const SOURCE_BOX_RUN_LIMIT: usize = {source_box_runs};\n"),
    )
    .expect("write generated repeat page limit");
}
