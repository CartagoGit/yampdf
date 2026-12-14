//! Bounded streaming downloads shared by the managed engine and Sass runtime.
use std::fs::{File, OpenOptions};
use std::io::{self, ErrorKind, Read, Write};
use std::path::Path;
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};

use crate::contract::errors_constant::{YamPdfError, IO_ERROR, SECURITY_POLICY};

pub(crate) struct DownloadPolicy<'a> {
    pub operation: &'static str,
    pub transport_error_code: &'static str,
    pub timeout_ms: u64,
    pub connect_timeout_ms: u64,
    pub max_bytes: u64,
    pub expected_bytes: Option<u64>,
    pub expected_sha256: Option<&'a str>,
    pub create_new: bool,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Stream one response to a file while enforcing the body deadline, size cap,
/// optional exact length/hash, and SHA-256 calculation.
pub(crate) fn download(
    url: &str,
    destination: &Path,
    policy: DownloadPolicy<'_>,
) -> Result<String, YamPdfError> {
    let timeout = Duration::from_millis(policy.timeout_ms);
    let connect_ms = policy.connect_timeout_ms.min(policy.timeout_ms);
    let agent = ureq::builder()
        .timeout(timeout)
        .timeout_connect(Duration::from_millis(connect_ms))
        .build();
    let deadline = Instant::now() + timeout;
    let timed_out = || YamPdfError::new(
        policy.transport_error_code,
        policy.operation,
        format!("{} download timed out (request budget {} ms, TCP connect budget {connect_ms} ms)", policy.operation, policy.timeout_ms),
    );
    let download_error = |context: &str, error: &(dyn std::error::Error + 'static)| {
        let socket_timed_out = std::iter::successors(Some(error), |cause| cause.source())
            .filter_map(|cause| cause.downcast_ref::<io::Error>())
            .any(|cause| cause.kind() == ErrorKind::TimedOut);
        if socket_timed_out || Instant::now() >= deadline {
            timed_out()
        } else {
            YamPdfError::new(policy.transport_error_code, policy.operation, format!("{context}: {error}"))
        }
    };
    let check_deadline = || if Instant::now() >= deadline { Err(timed_out()) } else { Ok(()) };
    let size_limit = || YamPdfError::new(
        SECURITY_POLICY,
        policy.operation,
        format!("download exceeds size cap ({} bytes)", policy.max_bytes),
    );

    let response = agent.get(url).call().map_err(|error| download_error("download failed", &error))?;
    check_deadline()?;
    if response.header("Transfer-Encoding").is_none() {
        if let Some(length) = response.header("Content-Length").and_then(|value| value.parse::<u64>().ok()) {
            if length > policy.max_bytes { return Err(size_limit()); }
            if policy.expected_bytes.is_some_and(|expected| expected != length) {
                return Err(YamPdfError::new(SECURITY_POLICY, policy.operation, "archive length does not match its manifest"));
            }
        }
    }
    let mut reader = response.into_reader();
    let mut options = OpenOptions::new();
    options.write(true);
    if policy.create_new { options.create_new(true); }
    else { options.create(true).truncate(true); }
    let mut file: File = options.open(destination)
        .map_err(|error| YamPdfError::new(IO_ERROR, policy.operation, format!("download staging: {error}")))?;
    let mut hasher = Sha256::new();
    let mut received = 0u64;
    let mut chunk = [0u8; 65536];
    loop {
        let n = reader.read(&mut chunk).map_err(|error| download_error("download read", &error))?;
        check_deadline()?;
        if n == 0 { break; }
        received = received.checked_add(n as u64).ok_or_else(size_limit)?;
        if received > policy.max_bytes || policy.expected_bytes.is_some_and(|expected| received > expected) {
            return Err(size_limit());
        }
        hasher.update(&chunk[..n]);
        file.write_all(&chunk[..n])
            .map_err(|error| YamPdfError::new(IO_ERROR, policy.operation, format!("download write: {error}")))?;
    }
    if policy.expected_bytes.is_some_and(|expected| received != expected) {
        return Err(YamPdfError::new(SECURITY_POLICY, policy.operation, "archive length does not match its manifest"));
    }
    let digest = hex(&hasher.finalize());
    if policy.expected_sha256.is_some_and(|expected| digest != expected) {
        return Err(YamPdfError::new(SECURITY_POLICY, policy.operation, "archive checksum mismatch"));
    }
    file.sync_all().map_err(|error| YamPdfError::new(IO_ERROR, policy.operation, format!("download sync: {error}")))?;
    Ok(digest)
}
