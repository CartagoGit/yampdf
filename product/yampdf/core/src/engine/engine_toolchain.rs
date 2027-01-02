//! Centrally tracked, checksum-verified browser toolchain metadata.
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::OnceLock;

#[derive(Debug, Deserialize)]
pub struct Manifest {
    pub version: String,
    #[serde(rename = "maxArchiveBytes")]
    pub max_archive_bytes: u64,
    pub revoked: Vec<String>,
    pub targets: HashMap<String, Target>,
}

#[derive(Debug, Deserialize)]
pub struct Target {
    pub url: String,
    pub sha256: String,
    #[serde(rename = "archiveRoot")]
    pub archive_root: String,
    pub executable: String,
}

static MANIFEST: OnceLock<Manifest> = OnceLock::new();

pub fn manifest() -> &'static Manifest {
    MANIFEST.get_or_init(|| {
        serde_json::from_str(include_str!("../../toolchain/chrome-headless-shell.json"))
            .expect("checked-in Chrome toolchain manifest must be valid JSON")
    })
}

pub fn target(key: &str) -> Option<&'static Target> {
    manifest().targets.get(key)
}

pub fn host_target() -> Option<&'static Target> {
    ENGINE_TARGET_KEY.and_then(target)
}

pub fn archive_relative_path(target: &Target) -> String {
    format!("{}/{}", target.archive_root, target.executable)
}

include!(concat!(env!("OUT_DIR"), "/engine_pin.rs"));

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn managed_pins_are_complete_and_keep_the_existing_x64_anchor() {
        let manifest = manifest();
        assert_eq!(manifest.version, ENGINE_VERSION);
        assert_eq!(manifest.max_archive_bytes, ENGINE_MAX_BYTES);
        let x64 = target("linux-x64-glibc").expect("Linux x64 GNU pin");
        assert_eq!(x64.sha256, "a471489f6d63a8bf235009d2a74f4465e9adff3c79eb8620602775a284b999af");
        assert_eq!(x64.url, "https://storage.googleapis.com/chrome-for-testing-public/158.0.8127.107/linux64/chrome-headless-shell-linux64.zip");
        for (key, expected_root) in [
            ("linux-x64-glibc", "chrome-headless-shell-linux64"),
            ("linux-arm64-glibc", "chrome-headless-shell-linux-arm64"),
            ("macos-arm64", "chrome-headless-shell-mac-arm64"),
            ("macos-x64", "chrome-headless-shell-mac-x64"),
        ] {
            let pin = target(key).expect("supported native target pin");
            assert_eq!(pin.archive_root, expected_root);
            assert_eq!(pin.executable, "chrome-headless-shell");
            assert_eq!(pin.sha256.len(), 64);
            assert!(pin.url.starts_with("https://storage.googleapis.com/chrome-for-testing-public/"));
            assert_eq!(archive_relative_path(pin), format!("{expected_root}/chrome-headless-shell"));
        }
        assert_eq!(
            target("linux-arm64-glibc").unwrap().sha256,
            "efa5fb5763113b9ef27ca815ec53550e20626c033681a59a7f00bbbde7a59bcd"
        );
        assert_eq!(target("linux-arm64-glibc").unwrap().url, "https://storage.googleapis.com/chrome-for-testing-public/158.0.8127.107/linux-arm64/chrome-headless-shell-linux-arm64.zip");
        assert_eq!(ENGINE_TARGET_SUPPORTED, host_target().is_some());
        assert!(target("linux-x64-musl").is_none());
        assert!(target("linux-arm64-musl").is_none());
        assert!(target("windows-arm64").is_none());
    }
}
