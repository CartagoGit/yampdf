//! Centrally tracked official Dart Sass archives and verified runtime members.
use serde::Deserialize;
use std::collections::BTreeMap;
use std::sync::OnceLock;

const MANIFEST_JSON: &str = include_str!("../../toolchain/dart-sass.json");

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SassManifest {
    pub version: String,
    pub source: String,
    pub license: String,
    pub targets: BTreeMap<String, SassTarget>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SassTarget {
    pub url: String,
    pub archive_format: String,
    pub archive_bytes: u64,
    pub archive_sha256: String,
    pub runtime_path: String,
    pub runtime_bytes: u64,
    pub runtime_sha256: String,
    pub snapshot_path: String,
    pub snapshot_bytes: u64,
    pub snapshot_sha256: String,
    pub license_path: String,
    pub license_bytes: u64,
    pub license_sha256: String,
}

static MANIFEST: OnceLock<SassManifest> = OnceLock::new();

pub fn manifest() -> &'static SassManifest {
    MANIFEST.get_or_init(|| {
        serde_json::from_str(MANIFEST_JSON)
            .expect("checked-in Dart Sass toolchain manifest must be valid JSON")
    })
}

pub fn target(key: &str) -> Option<&'static SassTarget> {
    manifest().targets.get(key)
}

/// Resolve only the release targets admitted by the verified manifest.
pub fn target_key_for(target_os: &str, target_arch: &str, target_env: &str) -> Option<&'static str> {
    match (target_os, target_arch) {
        ("linux", "x86_64") => match target_env {
            "gnu" => Some("linux-x64-glibc"),
            "musl" => Some("linux-x64-musl"),
            _ => None,
        },
        ("linux", "aarch64") => match target_env {
            "gnu" => Some("linux-arm64-glibc"),
            "musl" => Some("linux-arm64-musl"),
            _ => None,
        },
        ("macos", "x86_64") => Some("macos-x64"),
        ("macos", "aarch64") => Some("macos-arm64"),
        ("windows", "x86_64") => Some("windows-x64"),
        ("windows", "aarch64") => Some("windows-arm64"),
        _ => None,
    }
}

pub fn host_target_key() -> Option<&'static str> {
    let target_env = if cfg!(target_env = "gnu") {
        "gnu"
    } else if cfg!(target_env = "musl") {
        "musl"
    } else {
        ""
    };
    target_key_for(std::env::consts::OS, std::env::consts::ARCH, target_env)
}
