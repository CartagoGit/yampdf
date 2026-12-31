//! CDP render session — Rust port of tools/scripts/spike/render-session.script.ts
//! (the proven S1 lifecycle). Same flags, same waits:
//!   1. Page.lifecycleEvent "load" (document + blocking subresources)
//!   2. opt-in networkAlmostIdle/networkIdle (measured ~500ms floor; off by default)
//! Target reuse across sequential renders; drop target on failure; SIGKILL +
//! profile cleanup on close (no orphan processes — tested).

use std::collections::{BTreeMap, HashSet};
use std::io::{self, BufRead, BufReader, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
#[cfg(not(windows))]
use std::process::{Child as BrowserChild, Command, Stdio};
#[cfg(windows)]
use crate::io::windows_browser_service::BrowserChild;
use std::sync::{mpsc, atomic::{AtomicBool, Ordering}};
use std::time::{Duration, Instant};

use base64::Engine as _;
use serde_json::{json, Value};
use tungstenite::{Message, WebSocket};

use super::image_evidence_service::unique_direct_rgb_images;
use super::print_geometry_service::{restore_sheet, STATIC_PAGE_SIZE};
use crate::contract::job_contract::{
    enforce_render_source_bytes, enforce_render_stylesheet_count, image_evidence_limits,
    render_source_limits, ImageEvidenceLimits,
};
use crate::engine::engine_service::{ensure_engine, no_sandbox, system_chromium_sandbox, ApprovedEngine};
use crate::io::process_guard::{create_private_file, TempDir};
use crate::io::source_reader_service::read_source;
use crate::contract::errors_constant::{classify_engine_failure, YamPdfError, CANCELLED, ENGINE_UNAVAILABLE, IO_ERROR, RENDER_TIMEOUT, RESOURCE_MISSING};
use crate::contract::job_contract::{margin_mm, page_css_length, size_mm, RenderJob};
use crate::styles::styles_service::{
    prepare_render_stylesheet, rebase_stylesheet, RenderStylesheet, StylesheetSourceBudget,
};

type Ws = WebSocket<std::net::TcpStream>;

/// Arm the Linux signal before starting the directly owned browser process.
#[cfg(target_os = "linux")]
fn set_parent_death_signal(worker_pid: libc::pid_t) -> io::Result<()> {
    let zero: libc::c_ulong = 0;
    // SAFETY: this changes the calling child's signal setting and reads its
    // parent PID. Each variadic argument has the Linux ABI's word width.
    let result = unsafe {
        libc::prctl(
            libc::PR_SET_PDEATHSIG,
            libc::SIGKILL as libc::c_ulong,
            zero,
            zero,
            zero,
        )
    };
    if result == -1 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: getppid reads the current parent without accessing pointers.
    if unsafe { libc::getppid() } != worker_pid {
        return Err(io::Error::from_raw_os_error(libc::ESRCH));
    }
    Ok(())
}

pub struct RenderOptions {
    pub prefer_css_page_size: bool,
    pub size_mm: Option<[f64; 2]>,
    /// Page margin in mm (None = no margin).
    pub margin_mm: Option<f64>,
    pub js: bool,
    /// Whether the document may reach the NETWORK. False by default: the
    /// threat model says the network is disabled unless authorized, and a
    /// document that names an external URL must not make the machine
    /// contact it (an exfiltration channel and an SSRF primitive).
    pub network: bool,
    pub wait_for_network: bool,
}

/// A bounded, URL-free snapshot of image placements observed before printing.
/// Embedded image fields are populated only by the exact unique crosswalk below.
#[derive(Clone, Debug, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RenderImageEvidence {
    pub schema_version: u8,
    pub complete: bool,
    pub truncated: bool,
    pub omitted_placement_count: usize,
    pub placements: Vec<ImagePlacementEvidence>,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImagePlacementEvidence {
    pub placement_id: String,
    pub page_index: Option<u32>,
    pub source: ImageSourceEvidence,
    pub natural: ImageDimensions,
    pub printed: PrintedImageDimensions,
    pub embedded: EmbeddedImageEvidence,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImageSourceEvidence {
    pub kind: String,
    pub mime: Option<String>,
    pub sha256: Option<String>,
    pub pixel_sha256: Option<String>,
    pub byte_length: Option<usize>,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImageDimensions {
    pub width_px: Option<u32>,
    pub height_px: Option<u32>,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrintedImageDimensions {
    pub css_width_px: Option<f64>,
    pub css_height_px: Option<f64>,
    pub width_pt: Option<f64>,
    pub height_pt: Option<f64>,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EmbeddedImageEvidence {
    pub status: String,
    pub width_px: Option<u32>,
    pub height_px: Option<u32>,
    pub color_components: Option<u8>,
    pub retained_pixel_ratio: Option<f64>,
    pub psnr_db: Option<f64>,
}

pub struct RenderWithEvidence {
    pub pdf: Vec<u8>,
    pub image_evidence: Option<RenderImageEvidence>,
}

fn image_evidence_from_value(value: &Value, limits: &ImageEvidenceLimits) -> RenderImageEvidence {
    let rows = value.get("rows").and_then(Value::as_array).cloned().unwrap_or_default();
    let observed_total = value.get("total").and_then(Value::as_u64).unwrap_or(rows.len() as u64) as usize;
    let observation_complete = observed_total == rows.len() && observed_total <= limits.max_placements;
    let mut placements = Vec::new();
    for (index, row) in rows.iter().take(limits.max_placements).enumerate() {
        let natural = ImageDimensions {
            width_px: row.get("naturalWidth").and_then(Value::as_u64).map(|v| v as u32),
            height_px: row.get("naturalHeight").and_then(Value::as_u64).map(|v| v as u32),
        };
        let css_width = row.get("cssWidth").and_then(Value::as_f64).filter(|v| v.is_finite());
        let css_height = row.get("cssHeight").and_then(Value::as_f64).filter(|v| v.is_finite());
        placements.push(ImagePlacementEvidence {
            placement_id: format!("img-{:06}", index + 1),
            page_index: None,
            source: ImageSourceEvidence {
                kind: row.get("kind").and_then(Value::as_str).unwrap_or("unknown").to_string(),
                mime: safe_image_mime(row.get("mime").and_then(Value::as_str), limits.max_mime_bytes),
                sha256: row.get("sha256").and_then(Value::as_str).map(str::to_string),
                pixel_sha256: row.get("pixelSha256").and_then(Value::as_str).map(str::to_string),
                byte_length: row.get("byteLength").and_then(Value::as_u64).map(|v| v as usize),
            },
            natural,
            printed: PrintedImageDimensions {
                css_width_px: css_width,
                css_height_px: css_height,
                width_pt: css_width.map(|v| v * 0.75),
                height_pt: css_height.map(|v| v * 0.75),
            },
            embedded: EmbeddedImageEvidence {
                status: "unmatched".into(),
                width_px: None,
                height_px: None,
                color_components: None,
                retained_pixel_ratio: None,
                psnr_db: None,
            },
        });
    }
    let mut result = RenderImageEvidence {
        schema_version: 1,
        complete: observation_complete,
        truncated: !observation_complete && (observed_total > limits.max_placements || rows.len() != observed_total),
        omitted_placement_count: observed_total.saturating_sub(placements.len()),
        placements,
    };
    // Keep a hard serialized-size ceiling even if the row schema grows later.
    while serde_json::to_vec(&result).map(|bytes| bytes.len() > limits.metadata_bytes).unwrap_or(true)
        && !result.placements.is_empty()
    {
        result.placements.pop();
        result.omitted_placement_count = observed_total.saturating_sub(result.placements.len());
        result.complete = false;
        result.truncated = true;
    }
    result
}

fn safe_image_mime(value: Option<&str>, max_bytes: usize) -> Option<String> {
    let mime = value?;
    if mime.len() > max_bytes || !mime.is_ascii() {
        return None;
    }
    let mime = mime.to_ascii_lowercase();
    let subtype = mime.strip_prefix("image/")?;
    if subtype.is_empty() || !subtype.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'.' | b'-')) {
        return None;
    }
    Some(mime)
}

fn unknown_image_evidence() -> RenderImageEvidence {
    RenderImageEvidence {
        schema_version: 1,
        complete: false,
        truncated: false,
        omitted_placement_count: 0,
        placements: Vec::new(),
    }
}

pub(crate) fn attach_unique_pdf_image_matches(pdf: &[u8], evidence: &mut RenderImageEvidence) {
    // Missing/truncated source observations cannot establish that the
    // candidate was a single image placement in the document.
    if !evidence.complete || evidence.truncated {
        return;
    }
    let candidates = unique_direct_rgb_images(pdf, image_evidence_limits());
    if candidates.is_empty() {
        return;
    }
    for placement in &mut evidence.placements {
        if placement.source.kind != "inline-data"
            || placement.source.mime.as_deref() != Some("image/png")
            || placement.source.sha256.is_none()
            || placement.source.byte_length.is_none()
        {
            continue;
        }
        let Some(identity) = placement.source.pixel_sha256.as_deref() else { continue };
        let (Some(width), Some(height)) = (placement.natural.width_px, placement.natural.height_px) else {
            continue;
        };
        let matching: Vec<_> = candidates.iter().filter(|candidate| {
            candidate.width == width
                && candidate.height == height
                && pixel_hash_hex(&candidate.pixel_sha256) == identity
        }).collect();
        if matching.len() != 1 {
            continue;
        }
        let candidate = matching[0];
        placement.page_index = Some(candidate.page_index);
        placement.embedded = EmbeddedImageEvidence {
            status: "exact-pixels".into(),
            width_px: Some(candidate.width),
            height_px: Some(candidate.height),
            color_components: Some(3),
            retained_pixel_ratio: Some(1.0),
            psnr_db: None,
        };
    }
}

pub(crate) fn reset_pdf_image_matches(evidence: &mut RenderImageEvidence) {
    for placement in &mut evidence.placements {
        placement.page_index = None;
        placement.embedded = EmbeddedImageEvidence {
            status: "unmatched".into(),
            width_px: None,
            height_px: None,
            color_components: None,
            retained_pixel_ratio: None,
            psnr_db: None,
        };
    }
}

fn pixel_hash_hex(hash: &[u8; 32]) -> String {
    hash.iter().map(|byte| format!("{byte:02x}")).collect()
}

struct DocumentNavigation<'a> {
    frame_id: &'a str,
    loader_id: &'a str,
}

impl<'a> DocumentNavigation<'a> {
    fn from_response(response: &'a Value) -> Result<Self, YamPdfError> {
        if let Some(error) = response["errorText"].as_str() {
            return Err(YamPdfError::new(IO_ERROR, "render", format!("Chromium navigation: {error}")));
        }
        let missing_identity = || YamPdfError::new(IO_ERROR, "render", "Chromium did not start a new document");
        let frame_id = response["frameId"].as_str().filter(|id| !id.is_empty()).ok_or_else(missing_identity)?;
        let loader_id = response["loaderId"].as_str().filter(|id| !id.is_empty()).ok_or_else(missing_identity)?;
        Ok(Self { frame_id, loader_id })
    }

    fn lifecycle_name<'v>(&self, event: &'v Value, session_id: &str) -> Option<&'v str> {
        if event["method"].as_str() == Some("Page.lifecycleEvent")
            && event["sessionId"].as_str() == Some(session_id)
            && event.pointer("/params/frameId").and_then(Value::as_str) == Some(self.frame_id)
            && event.pointer("/params/loaderId").and_then(Value::as_str) == Some(self.loader_id)
        {
            return event.pointer("/params/name").and_then(Value::as_str);
        }
        None
    }

    fn consume_event(&self, pending: &mut Vec<Value>, names: &[&str], session_id: &str) -> bool {
        pending.retain(|event| self.lifecycle_name(event, session_id).is_some());
        if let Some(index) = pending.iter().position(|event| {
            self.lifecycle_name(event, session_id).is_some_and(|name| names.contains(&name))
        }) {
            pending.remove(index);
            return true;
        }
        false
    }
}

type StylesheetSnapshots = BTreeMap<String, PathBuf>;

struct StylesheetFetch {
    session_id: String,
    frame_id: String,
    snapshots: StylesheetSnapshots,
    pending: HashSet<u64>,
}

fn stylesheet_url_pattern(url: &str) -> String {
    url.replace('\\', "\\\\").replace('*', "\\*").replace('?', "\\?")
}

pub(crate) struct StagedRender {
    html_path: PathBuf,
    stylesheets: StylesheetSnapshots,
    _stylesheet_directory: Option<TempDir>,
}

pub struct RenderSession {
    engine: EngineGuard,
    ws: Ws,
    next_id: u64,
    reusable_target: Option<(String, String)>,
    timeout: Duration,
    pending_events: Vec<Value>,
    stylesheet_fetch: Option<StylesheetFetch>,
    pub engine_version: String,
}

#[cfg(not(windows))]
fn engine_command(binary: &Path, args: &[String], system_sandbox: Option<&Path>) -> Command {
    let mut command = Command::new(binary);
    command.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    match system_sandbox {
        Some(helper) => command.env("CHROME_DEVEL_SANDBOX", helper),
        None => command.env_remove("CHROME_DEVEL_SANDBOX"),
    };
    command
}

/// Start the owned browser. Linux arms parent-death handling before exec.
#[cfg(not(windows))]
fn spawn_engine(binary: &Path, args: &[String], system_sandbox: Option<&Path>) -> std::io::Result<BrowserChild> {
    let mut proc = engine_command(binary, args, system_sandbox);
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::process::CommandExt;

        // SAFETY: getpid reads the PID of the current worker and takes no pointers.
        let worker_pid = unsafe { libc::getpid() };
        // SAFETY: the post-fork setup makes only the two Linux calls and
        // returns an OS error before executing the browser on failure.
        unsafe {
            proc.pre_exec(move || set_parent_death_signal(worker_pid));
        }
    }
    proc.spawn()
}

#[cfg(windows)]
fn spawn_engine(binary: &Path, args: &[String], _system_sandbox: Option<&Path>) -> std::io::Result<BrowserChild> {
    let args: Vec<_> = args.iter().map(std::ffi::OsStr::new).collect();
    BrowserChild::spawn(binary, &args, false)
}

/// Allocate a private staging directory and transfer cleanup to the caller.
pub fn staging_dir() -> Result<PathBuf, YamPdfError> {
    owned_staging_dir().map(TempDir::release)
}

pub(super) fn owned_staging_dir() -> Result<TempDir, YamPdfError> {
    temp_dir("yampdf-rs-planner-")
}

fn temp_dir(prefix: &str) -> Result<TempDir, YamPdfError> {
    TempDir::create(&std::env::temp_dir(), prefix)
        .map_err(|error| YamPdfError::new(IO_ERROR, "render", format!("cannot create staging dir: {error}")))
}

/// Owns the profile before engine startup and removes it after the engine
/// stops, including startup errors and explicit session shutdown.
struct EngineGuard {
    proc: Option<BrowserChild>,
    profile: Option<TempDir>,
}

impl EngineGuard {
    fn new(profile: TempDir) -> Self {
        Self { proc: None, profile: Some(profile) }
    }

    fn close(&mut self) {
        if let Some(mut proc) = self.proc.take() {
            let _ = proc.kill();
            let _ = proc.wait();
        }
        drop(self.profile.take());
    }
}

impl Drop for EngineGuard {
    fn drop(&mut self) {
        self.close();
    }
}

const DEVTOOLS_LINE_LIMIT: usize = 4096;

fn devtools_url(line: &[u8]) -> Option<String> {
    let line = std::str::from_utf8(line).ok()?;
    let (_, url) = line.split_once("DevTools listening on ")?;
    Some(url.trim().to_owned())
}

/// The startup pipe may close, stay silent, or contain arbitrarily long lines.
/// Keep only a bounded line and never expose its diagnostic contents.
fn read_devtools_url(stderr: impl Read) -> Result<String, &'static str> {
    let mut reader = BufReader::new(stderr);
    let mut line = Vec::with_capacity(256);
    let mut oversized = false;
    loop {
        let bytes = reader.fill_buf().map_err(|_| "Chromium stderr read failed before announcing DevTools")?;
        if bytes.is_empty() {
            return if !oversized {
                devtools_url(&line).ok_or("Chromium stderr closed before announcing DevTools")
            } else {
                Err("Chromium stderr closed before announcing DevTools")
            };
        }
        let newline = bytes.iter().position(|byte| *byte == b'\n');
        let end = newline.unwrap_or(bytes.len());
        if !oversized && line.len() + end <= DEVTOOLS_LINE_LIMIT {
            line.extend_from_slice(&bytes[..end]);
        } else {
            oversized = true;
        }
        reader.consume(end + usize::from(newline.is_some()));
        if newline.is_some() {
            if !oversized {
                if let Some(url) = devtools_url(&line) { return Ok(url); }
            }
            line.clear();
            oversized = false;
        }
    }
}

fn command_result(mut reply: Value) -> Result<Value, YamPdfError> {
    if let Some(error) = reply.get("error") {
        return Err(classify_engine_failure(&error.to_string(), "render"));
    }
    Ok(reply.get_mut("result").map(Value::take).unwrap_or_else(|| json!({})))
}

/// A protocol rejection can omit the optional measurement. Transport errors and
/// elapsed time belong to the whole print operation and must reach the caller.
fn print_with_sheet_probe(
    params: Value,
    probe: bool,
    deadline: Instant,
    mut exchange: impl FnMut(&str, Value, Instant) -> Result<Value, YamPdfError>,
) -> Result<(Option<Value>, Value), YamPdfError> {
    let css_size = if probe {
        let reply = exchange("Runtime.evaluate", json!({
            "expression": STATIC_PAGE_SIZE, "returnByValue": true, "userGesture": false,
        }), deadline)?;
        reply.pointer("/result/result/value").cloned()
    } else {
        None
    };
    remaining_time(deadline, "Page.printToPDF")?;
    let pdf = command_result(exchange("Page.printToPDF", params, deadline)?)?;
    Ok((css_size, pdf))
}

fn remaining_time(deadline: Instant, label: &str) -> Result<Duration, YamPdfError> {
    let remaining = deadline.saturating_duration_since(Instant::now());
    if remaining.is_zero() {
        Err(YamPdfError::new(RENDER_TIMEOUT, "render", label))
    } else {
        Ok(remaining)
    }
}

fn startup_socket_error(error: io::Error, deadline: Instant, label: &str) -> YamPdfError {
    let code = if error.kind() == ErrorKind::TimedOut || Instant::now() >= deadline {
        RENDER_TIMEOUT
    } else {
        ENGINE_UNAVAILABLE
    };
    YamPdfError::new(code, "render", label)
}

fn startup_checkpoint(cancel: &AtomicBool) -> Result<(), YamPdfError> {
    if cancel.load(Ordering::Relaxed) {
        return Err(YamPdfError::new(CANCELLED, "render", "render startup cancelled"));
    }
    Ok(())
}

fn connect_devtools(url: &str, deadline: Instant, cancel: &AtomicBool) -> Result<Ws, YamPdfError> {
    startup_checkpoint(cancel)?;
    let rest = url.strip_prefix("ws://").ok_or_else(|| YamPdfError::new(ENGINE_UNAVAILABLE, "render", "bad devtools url"))?;
    let (hostport, _) = rest.split_once('/').ok_or_else(|| YamPdfError::new(ENGINE_UNAVAILABLE, "render", "bad devtools url"))?;
    let socket = hostport.parse::<std::net::SocketAddr>()
        .map_err(|_| YamPdfError::new(ENGINE_UNAVAILABLE, "render", "invalid cdp address"))?;
    if !socket.ip().is_loopback() {
        return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "render", "cdp address is not loopback"));
    }
    let stream = std::net::TcpStream::connect_timeout(&socket, remaining_time(deadline, "cdp connect deadline")?)
        .map_err(|error| startup_socket_error(error, deadline, "cdp connect"))?;
    stream.set_nonblocking(true).map_err(|error| startup_socket_error(error, deadline, "cdp socket mode"))?;
    // A nonblocking handshake yields whenever it cannot progress. Resume it
    // against the same deadline, including partial responses from the engine.
    remaining_time(deadline, "cdp handshake deadline")?;
    let mut handshake = tungstenite::client(url, stream);
    loop {
        startup_checkpoint(cancel)?;
        match handshake {
            Ok((mut ws, _)) => {
                remaining_time(deadline, "cdp handshake deadline")?;
                ws.get_mut().set_nonblocking(false)
                    .map_err(|error| startup_socket_error(error, deadline, "cdp socket mode"))?;
                return Ok(ws);
            }
            Err(tungstenite::HandshakeError::Interrupted(pending)) => {
                std::thread::sleep(remaining_time(deadline, "cdp handshake deadline")?.min(Duration::from_millis(5)));
                remaining_time(deadline, "cdp handshake deadline")?;
                handshake = pending.handshake();
            }
            Err(tungstenite::HandshakeError::Failure(_)) => {
                remaining_time(deadline, "cdp handshake deadline")?;
                return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "render", "cdp handshake failed"));
            }
        }
    }
}

impl RenderSession {
    /// Start the pinned engine and attach to its browser-level CDP socket.
    pub fn start(chrome_override: Option<&ApprovedEngine>, timeout_ms: u64) -> Result<Self, YamPdfError> {
        Self::start_controlled(chrome_override, timeout_ms, &AtomicBool::new(false))
    }

    pub(crate) fn start_controlled(chrome_override: Option<&ApprovedEngine>, timeout_ms: u64, cancel: &AtomicBool) -> Result<Self, YamPdfError> {
        startup_checkpoint(cancel)?;
        let sandbox_disabled = no_sandbox();
        let sandbox_helper = system_chromium_sandbox(
            std::env::var("YAMPDF_CHROMIUM_SYSTEM_SANDBOX").as_deref() == Ok("1"),
            sandbox_disabled,
        )?;
        let chrome = match chrome_override {
            Some(engine) => engine.path().to_path_buf(),
            None => ensure_engine("pinned")?,
        };
        if !chrome.exists() {
            return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "render", format!("{} (run fetch-engine)", chrome.display())));
        }
        let timeout = Duration::from_millis(timeout_ms.max(1000));
        let deadline = Instant::now() + timeout;
        let profile_dir = temp_dir("yampdf-rs-session-")?;
        let mut args: Vec<String> = vec![
            "--headless".into(),
            "--remote-debugging-port=0".into(),
            format!("--user-data-dir={}", profile_dir.path().display()),
            "--no-first-run".into(),
            "--no-default-browser-check".into(),
            "--disable-background-networking".into(),
            "--disable-component-update".into(),
            "--disable-sync".into(),
            "--metrics-recording-only".into(),
            "--password-store=basic".into(),
            "--use-mock-keychain".into(),
        ];
        if sandbox_disabled {
            args.extend(["--no-sandbox".into(), "--disable-setuid-sandbox".into(), "--disable-dev-shm-usage".into()]);
        }
        args.push("about:blank".into());
        let mut guard = EngineGuard::new(profile_dir);
        let proc = match spawn_engine(&chrome, &args, sandbox_helper) {
            Ok(proc) => proc,
            Err(e) => {
                // The guard is dropped here: the directory goes with it.
                return Err(YamPdfError::new(
                    ENGINE_UNAVAILABLE,
                    "render",
                    format!("spawn {}: {e}", chrome.display()),
                ));
            }
        };
        // From here on the engine and its profile belong to the guard: every
        // path that fails cleans them up.
        guard.proc = Some(proc);

        // Read "DevTools listening on ws://…" from stderr with a deadline.
        let proc = guard.proc.as_mut().expect("the guard holds the engine");
        let stderr = proc.stderr.take().unwrap();
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || { let _ = tx.send(read_devtools_url(stderr)); });
        let ws_url = loop {
            startup_checkpoint(cancel)?;
            match rx.recv_timeout(remaining_time(deadline, "devtools url")?.min(Duration::from_millis(25))) {
                Ok(Ok(url)) => break url,
                Ok(Err(detail)) => return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "render", detail)),
                Err(mpsc::RecvTimeoutError::Disconnected) => return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "render", "Chromium startup channel disconnected")),
                Err(mpsc::RecvTimeoutError::Timeout) => continue,
            }
        };
        let ws = connect_devtools(&ws_url, deadline, cancel)?;

        let mut s = Self {
            engine: guard,
            ws,
            next_id: 0,
            reusable_target: None,
            timeout,
            pending_events: Vec::new(),
            stylesheet_fetch: None,
            engine_version: String::new(),
        };
        // Browser version is optional and receives only the remaining startup budget.
        if let Ok(remaining) = remaining_time(deadline, "cdp version deadline") {
            s.ws.get_mut().set_write_timeout(Some(remaining))
                .map_err(|error| startup_socket_error(error, deadline, "cdp socket deadline"))?;
            if let Ok(v) = s.send_until_controlled("Browser.getVersion", json!({}), None, deadline, Some(cancel)) {
                s.engine_version = v.get("product").and_then(|p| p.as_str()).unwrap_or("").to_string();
            }
        }
        startup_checkpoint(cancel)?;
        s.ws.get_mut().set_read_timeout(Some(timeout))
            .and_then(|_| s.ws.get_mut().set_write_timeout(Some(timeout)))
            .map_err(|_| YamPdfError::new(ENGINE_UNAVAILABLE, "render", "cdp socket deadline"))?;
        Ok(s)
    }

    /// Read one message from the engine, waiting for it.
    ///
    /// The socket carries a read timeout of its own. When it expires the
    /// socket says it had nothing to read (the operating system calls it
    /// EAGAIN), which is NOT a broken connection: the answer is simply not
    /// there yet. The wait goes on until the render's deadline decides
    /// that the wait is over, and the deadline answers with the honest
    /// RENDER_TIMEOUT.
    fn read_message(&mut self, deadline: Instant, label: &str) -> Result<Message, YamPdfError> {
        self.read_message_controlled(deadline, label, None)
    }

    fn read_message_controlled(&mut self, deadline: Instant, label: &str, cancel: Option<&AtomicBool>) -> Result<Message, YamPdfError> {
        loop {
            if let Some(cancel) = cancel { startup_checkpoint(cancel)?; }
            let mut remaining = remaining_time(deadline, label)?;
            if cancel.is_some() { remaining = remaining.min(Duration::from_millis(25)); }
            self.ws.get_mut().set_read_timeout(Some(remaining))
                .map_err(|_| YamPdfError::new(ENGINE_UNAVAILABLE, "render", "cdp socket deadline"))?;
            match self.ws.read() {
                Ok(message) => return Ok(message),
                Err(tungstenite::Error::Io(ref e))
                    if e.kind() == ErrorKind::WouldBlock || e.kind() == ErrorKind::TimedOut =>
                {
                    // The socket's own timeout expired: no answer yet. The
                    // deadline is checked again before the next wait.
                }
                Err(e) => {
                    return Err(classify_engine_failure(&format!("cdp read: {e}"), "render"));
                }
            }
        }
    }

    fn write_command(&mut self, method: &str, params: Value, session_id: Option<&str>) -> Result<u64, YamPdfError> {
        self.next_id += 1;
        let id = self.next_id;
        let mut msg = json!({"id": id, "method": method, "params": params});
        if let Some(sid) = session_id { msg["sessionId"] = json!(sid); }
        self.ws.send(Message::Text(msg.to_string().into()))
            .map_err(|e| classify_engine_failure(&format!("cdp send: {e}"), "render"))?;
        Ok(id)
    }

    fn handle_stylesheet_fetch(&mut self, message: &Value) -> Result<(), YamPdfError> {
        let Some(fetch) = self.stylesheet_fetch.as_mut() else { return Ok(()) };
        if let Some(id) = message["id"].as_u64() {
            if fetch.pending.remove(&id) {
                if let Some(error) = message.get("error") {
                    return Err(classify_engine_failure(&format!("stylesheet response: {error}"), "render"));
                }
            }
            return Ok(());
        }
        if message["method"].as_str() != Some("Fetch.requestPaused")
            || message["sessionId"].as_str() != Some(fetch.session_id.as_str())
        {
            return Ok(());
        }
        let event = &message["params"];
        let request_id = event["requestId"].as_str()
            .ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "paused stylesheet request has no ID"))?;
        let request = &event["request"];
        let snapshot = request["url"].as_str().and_then(|url| fetch.snapshots.get(url));
        let (method, params) = match snapshot {
            Some(path) if event["resourceType"].as_str() == Some("Stylesheet")
                && event["frameId"].as_str() == Some(fetch.frame_id.as_str())
                && request["method"].as_str() == Some("GET") => {
                let css = read_stylesheet_snapshot(path)?;
                ("Fetch.fulfillRequest", json!({
                    "requestId": request_id, "responseCode": 200,
                    "responseHeaders": [{"name": "Content-Type", "value": "text/css; charset=utf-8"}],
                    "body": base64::engine::general_purpose::STANDARD.encode(css),
                }))
            }
            _ => ("Fetch.continueRequest", json!({"requestId": request_id})),
        };
        let session_id = fetch.session_id.clone();
        let id = self.write_command(method, params, Some(&session_id))?;
        if let Some(fetch) = self.stylesheet_fetch.as_mut() { fetch.pending.insert(id); }
        Ok(())
    }

    /// Send a CDP command and wait for its id-matched result.
    fn send(&mut self, method: &str, params: Value, session_id: Option<&str>) -> Result<Value, YamPdfError> {
        self.send_until(method, params, session_id, Instant::now() + self.timeout)
    }

    fn send_until(&mut self, method: &str, params: Value, session_id: Option<&str>, deadline: Instant) -> Result<Value, YamPdfError> {
        self.send_until_controlled(method, params, session_id, deadline, None)
    }

    fn send_until_controlled(&mut self, method: &str, params: Value, session_id: Option<&str>, deadline: Instant, cancel: Option<&AtomicBool>) -> Result<Value, YamPdfError> {
        command_result(self.exchange_until(method, params, session_id, deadline, cancel)?)
    }

    fn exchange_until(&mut self, method: &str, params: Value, session_id: Option<&str>, deadline: Instant, cancel: Option<&AtomicBool>) -> Result<Value, YamPdfError> {
        remaining_time(deadline, method)?;
        if let Some(cancel) = cancel { startup_checkpoint(cancel)?; }
        let id = self.write_command(method, params, session_id)?;
        loop {
            if Instant::now() > deadline {
                return Err(YamPdfError::new(RENDER_TIMEOUT, "render", method));
            }
            let m = self.read_message_controlled(deadline, method, cancel)?;
            let Message::Text(txt) = m else { continue };
            let v: Value = serde_json::from_str(&txt)
                .map_err(|e| classify_engine_failure(&format!("cdp json: {e}"), "render"))?;
            self.handle_stylesheet_fetch(&v)?;
            if v.get("id").and_then(|i| i.as_u64()) == Some(id) {
                return Ok(v);
            }
            if v["method"].as_str() == Some("Page.lifecycleEvent") {
                self.pending_events.push(v);
            }
        }
    }

    /// Wait for a lifecycle phase of the main frame's current navigation.
    fn wait_lifecycle(
        &mut self,
        names: &[&str],
        session_id: &str,
        navigation: &DocumentNavigation<'_>,
        label: &str,
    ) -> Result<(), YamPdfError> {
        let deadline = Instant::now() + self.timeout;
        if navigation.consume_event(&mut self.pending_events, names, session_id) {
            return Ok(());
        }
        loop {
            let m = self.read_message(deadline, label)?;
            let Message::Text(txt) = m else { continue };
            let Ok(event) = serde_json::from_str::<Value>(&txt) else { continue };
            self.handle_stylesheet_fetch(&event)?;
            if let Some(name) = navigation.lifecycle_name(&event, session_id) {
                if names.contains(&name) {
                    return Ok(());
                }
                self.pending_events.push(event);
            }
        }
    }

    /// Render one staged HTML file to PDF bytes. The ordinary path does not
    /// request or construct image evidence.
    pub fn render(&mut self, html_path: &PathBuf, opts: &RenderOptions) -> Result<Vec<u8>, YamPdfError> {
        self.render_internal(html_path, opts, false, None).map(|result| result.pdf)
    }

    /// Opt-in render that returns a bounded placement snapshot beside the
    /// exact PDF bytes produced by the single printToPDF call.
    pub fn render_with_evidence(&mut self, html_path: &PathBuf, opts: &RenderOptions) -> Result<RenderWithEvidence, YamPdfError> {
        self.render_internal(html_path, opts, true, None)
    }

    pub(crate) fn render_staged(&mut self, staged: StagedRender, opts: &RenderOptions, include_evidence: bool) -> Result<RenderWithEvidence, YamPdfError> {
        self.render_internal(&staged.html_path, opts, include_evidence, Some(staged.stylesheets))
    }

    fn create_target(&mut self) -> Result<(String, String), YamPdfError> {
        let target = self.send("Target.createTarget", json!({"url": "about:blank"}), None)?;
        let target_id = target["targetId"].as_str()
            .ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "Chromium did not return a target ID"))?;
        let result = (|| {
            let attached = self.send("Target.attachToTarget", json!({"targetId": target_id, "flatten": true}), None)?;
            let session_id = attached["sessionId"].as_str()
                .ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "Chromium did not return a session ID"))?;
            self.send("Page.enable", json!({}), Some(session_id))?;
            self.send("Page.setLifecycleEventsEnabled", json!({"enabled": true}), Some(session_id))?;
            Ok((target_id.to_owned(), session_id.to_owned()))
        })();
        if result.is_err() { let _ = self.send("Target.closeTarget", json!({"targetId": target_id}), None); }
        result
    }

    fn close_target(&mut self, target_id: &str) -> Result<(), YamPdfError> {
        let closed = self.send("Target.closeTarget", json!({"targetId": target_id}), None)?;
        if closed["success"].as_bool() != Some(true) {
            return Err(YamPdfError::new(IO_ERROR, "render", "Chromium did not close the target"));
        }
        Ok(())
    }

    fn enable_stylesheet_fetch(&mut self, session_id: &str, snapshots: StylesheetSnapshots) -> Result<(), YamPdfError> {
        let frame = self.send("Page.getFrameTree", json!({}), Some(session_id))?;
        let frame_id = frame.pointer("/frameTree/frame/id").and_then(Value::as_str)
            .ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "Chromium did not return a main frame ID"))?;
        let patterns = snapshots.keys().map(|url| json!({
            "urlPattern": stylesheet_url_pattern(url), "resourceType": "Stylesheet", "requestStage": "Request",
        })).collect::<Vec<_>>();
        self.send("Network.setCacheDisabled", json!({"cacheDisabled": true}), Some(session_id))?;
        self.stylesheet_fetch = Some(StylesheetFetch {
            session_id: session_id.to_owned(), frame_id: frame_id.to_owned(), snapshots, pending: HashSet::new(),
        });
        self.send("Fetch.enable", json!({"patterns": patterns}), Some(session_id))?;
        Ok(())
    }

    fn render_internal(&mut self, html_path: &PathBuf, opts: &RenderOptions, include_evidence: bool, staged_stylesheets: Option<StylesheetSnapshots>) -> Result<RenderWithEvidence, YamPdfError> {
        if !html_path.exists() {
            return Err(YamPdfError::new(RESOURCE_MISSING, "render", format!("html not found: {}", html_path.display())));
        }
        let absolute_html = std::path::absolute(html_path)
            .map_err(|error| YamPdfError::new(IO_ERROR, "render", format!("document path: {error}")))?;
        let document_url = url::Url::from_file_path(&absolute_html)
            .map_err(|()| YamPdfError::new(IO_ERROR, "render", "document path cannot be represented as a file URL"))?;
        // Direct session callers receive the exact browser stream. Only
        // static CSS-sized jobs staged by the planner can restore sheet edges.
        let restore_css_size = staged_stylesheets.is_some() && !opts.js
            && opts.prefer_css_page_size && opts.size_mm.is_none();
        let stylesheets = staged_stylesheets.unwrap_or_default();
        let isolated = !stylesheets.is_empty();
        let (target_id, session_id) = if isolated {
            // A fresh target prevents intercepting requests from the previous
            // document. The owned Chromium process is still reused.
            if let Some((previous, _)) = self.reusable_target.take() { self.close_target(&previous)?; }
            self.create_target()?
        } else {
            if self.reusable_target.is_none() { self.reusable_target = Some(self.create_target()?); }
            self.reusable_target.clone().expect("the ordinary target exists")
        };
        let result = (|| -> Result<RenderWithEvidence, YamPdfError> {
            self.send("Emulation.setScriptExecutionDisabled", json!({"value": !opts.js}), Some(&session_id))?;
            // The network is disabled unless the job authorizes it, and the
            // blocking goes in BEFORE the navigation so the very first
            // request cannot escape. The local schemes are deliberately not
            // blocked: the document itself is navigated to as a file, and a
            // data: resource is part of the document rather than of the
            // network — blocking them would break every render.
            //
            // This is the CDP half of the threat model's promise; the
            // process/OS isolation it also asks for is separate work. The
            // target is reused, so write the COMPLETE policy for every
            // document: an authorized document must clear the previous
            // blocked list before navigation, and a later blocked document
            // must restore it.
            self.send("Network.enable", json!({}), Some(&session_id))?;
            if !opts.network {
                self.send(
                    "Network.setBlockedURLs",
                    json!({"urls": ["http://*", "https://*", "ws://*", "wss://*", "ftp://*"]}),
                    Some(&session_id),
                )?;
            } else {
                self.send(
                    "Network.setBlockedURLs",
                    json!({"urls": []}),
                    Some(&session_id),
                )?;
            }
            // Discover print-only styles and resources as the document loads.
            self.send("Emulation.setEmulatedMedia", json!({"media": "print"}), Some(&session_id))?;
            if isolated { self.enable_stylesheet_fetch(&session_id, stylesheets)?; }
            self.pending_events.clear();
            let response = self.send("Page.navigate", json!({"url": document_url.as_str()}), Some(&session_id))?;
            let navigation = DocumentNavigation::from_response(&response)?;
            self.wait_lifecycle(&["load"], &session_id, &navigation, "load")?;
            if opts.wait_for_network {
                self.wait_lifecycle(&["networkIdle", "networkAlmostIdle"], &session_id, &navigation, "networkIdle")?;
            }
            let mut image_evidence = if include_evidence {
                Some(self.observe_image_placements(&session_id).unwrap_or_else(|_| unknown_image_evidence()))
            } else {
                None
            };
            let mut params = json!({
                "printBackground": true,
                "generateTaggedPDF": true,
                "transferMode": "ReturnAsBase64",
            });
            // With an API size, keep zero as the browser's fallback margin.
            // A margin declared by @page takes precedence over that fallback.
            if opts.size_mm.is_some() {
                let margin_in = opts.margin_mm.unwrap_or(0.0) / 25.4;
                params["marginTop"] = json!(margin_in);
                params["marginBottom"] = json!(margin_in);
                params["marginLeft"] = json!(margin_in);
                params["marginRight"] = json!(margin_in);
            }
            if opts.prefer_css_page_size {
                params["preferCSSPageSize"] = json!(true);
            } else if let Some([w, h]) = opts.size_mm {
                // CDP rotates paper when `landscape` is true. Feed portrait
                // dimensions and let CDP perform the one rotation explicitly;
                // otherwise a conflicting CSS @page orientation can turn a
                // declared 50x30 page into 30x50.
                let landscape = w > h;
                params["preferCSSPageSize"] = json!(false);
                params["landscape"] = json!(landscape);
                params["paperWidth"] = json!(w / 25.4);
                params["paperHeight"] = json!(h / 25.4);
            }
            let (css_size, r) = print_with_sheet_probe(
                params, restore_css_size, Instant::now() + self.timeout,
                |method, params, deadline| self.exchange_until(method, params, Some(&session_id), deadline, None),
            )?;
            let data = r["data"].as_str().ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "printToPDF returned no data"))?;
            let mut pdf = base64::engine::general_purpose::STANDARD
                .decode(data)
                .map_err(|e| YamPdfError::new(IO_ERROR, "render", format!("base64: {e}")))?;
            if let Some(corrected) = css_size.as_ref().and_then(|value| restore_sheet(&pdf, value)) {
                pdf = corrected;
            }
            if !opts.js {
                if let Some(evidence) = &mut image_evidence {
                attach_unique_pdf_image_matches(&pdf, evidence);
                }
            }
            Ok(RenderWithEvidence { pdf, image_evidence })
        })();
        self.stylesheet_fetch = None;
        if isolated || result.is_err() {
            if !isolated { self.reusable_target = None; }
            let closed = self.close_target(&target_id);
            if result.is_ok() { closed?; }
        }
        result
    }

    fn observe_image_placements(&mut self, session_id: &str) -> Result<RenderImageEvidence, YamPdfError> {
        let limits = image_evidence_limits();
        // Only inline data:image sources are read for a digest, and only up to
        // a small aggregate byte budget. Other sources contribute dimensions
        // and a safe kind label; their URLs and paths never leave Chromium.
        let expression = format!(r#"(async () => {{
          const rows = [];
          let digestBytes = 0;
          let pixelDigestBytes = 0;
          const images = document.images;
          const total = images.length;
          const selected = [];
          for (let i = 0; i < Math.min(total, {}); i++) selected.push(images[i]);
          for (let i = 0; i < selected.length; i++) {{
            const image = selected[i];
            const src = image.currentSrc || image.src || '';
            let kind = 'other';
            let mime = null;
            let sha256 = null;
            let pixelSha256 = null;
            let byteLength = null;
            if (src.startsWith('data:image/')) {{
              kind = 'inline-data';
              const metadataEnd = src.indexOf(',');
              mime = metadataEnd > 0 ? (src.slice(5, metadataEnd).split(';')[0] || null).toLowerCase() : null;
              if (src.length <= {} && digestBytes < {}) try {{
                const blob = await fetch(src).then(response => response.blob());
                mime = blob.type || mime;
                if (blob.size <= {} && digestBytes + blob.size <= {}) {{
                  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
                  sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
                  byteLength = blob.size;
                  digestBytes += blob.size;
                  const css = getComputedStyle(image);
                  const rect = image.getBoundingClientRect();
                  const width = image.naturalWidth;
                  const height = image.naturalHeight;
                  const pixelBytes = width * height * 3;
                  const visible = image.isConnected && image.complete && css.display !== 'none'
                    && css.visibility !== 'hidden' && Number(css.opacity) > 0 && rect.width > 0 && rect.height > 0;
                  if (mime === 'image/png' && visible && width > 0 && height > 0
                      && width <= {} && height <= {} && pixelBytes <= {} - pixelDigestBytes) {{
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const context = canvas.getContext('2d', {{willReadFrequently: true}});
                    if (context) {{
                      context.drawImage(image, 0, 0);
                      const rgba = context.getImageData(0, 0, width, height).data;
                      pixelDigestBytes += pixelBytes;
                      const rgb = new Uint8Array(pixelBytes);
                      let opaque = true;
                      for (let source = 0, target = 0; source < rgba.length; source += 4, target += 3) {{
                        if (rgba[source + 3] !== 255) opaque = false;
                        rgb[target] = rgba[source];
                        rgb[target + 1] = rgba[source + 1];
                        rgb[target + 2] = rgba[source + 2];
                      }}
                      if (opaque) {{
                        const pixelDigest = await crypto.subtle.digest('SHA-256', rgb);
                        pixelSha256 = Array.from(new Uint8Array(pixelDigest), b => b.toString(16).padStart(2, '0')).join('');
                      }}
                    }}
                  }}
                }}
              }} catch (_) {{ /* retain observed facts; unavailable digest stays null */ }}
            }} else if (src.startsWith('file:')) {{
              kind = 'local-file';
            }} else if (src.startsWith('blob:')) {{
              kind = 'blob';
            }} else if (src.startsWith('http:') || src.startsWith('https:')) {{
              kind = 'remote';
            }}
            const rect = image.getBoundingClientRect();
            const safeMime = typeof mime === 'string' && mime.length <= {}
              && /^image\/[a-z0-9.+-]+$/i.test(mime) ? mime.toLowerCase() : null;
            rows.push({{
              kind, mime: safeMime, sha256, pixelSha256, byteLength,
              naturalWidth: Number.isFinite(image.naturalWidth) ? image.naturalWidth : null,
              naturalHeight: Number.isFinite(image.naturalHeight) ? image.naturalHeight : null,
              cssWidth: Number.isFinite(rect.width) ? rect.width : null,
              cssHeight: Number.isFinite(rect.height) ? rect.height : null
            }});
          }}
          return {{ total, rows }};
        }})()"#, limits.max_placements + 1, limits.inline_source_bytes * 3 + 128,
            limits.inline_source_bytes, limits.inline_source_bytes, limits.inline_source_bytes,
            limits.max_dimension, limits.max_dimension, limits.browser_decoded_pixel_bytes, limits.max_mime_bytes);
        let value = self.send("Runtime.evaluate", json!({
            "expression": expression,
            "awaitPromise": true,
            "returnByValue": true,
            "userGesture": false
        }), Some(session_id))?;
        let payload = value.pointer("/result/value").cloned().unwrap_or(Value::Null);
        if payload.is_null() || payload.get("total").and_then(Value::as_u64).is_none() {
            return Ok(RenderImageEvidence {
                schema_version: 1,
                complete: false,
                truncated: false,
                omitted_placement_count: 0,
                placements: Vec::new(),
            });
        }
        Ok(image_evidence_from_value(&payload, limits))
    }

    /// Close target, socket, SIGKILL the engine, remove the profile.
    pub fn close(&mut self) {
        if let Some((target_id, _)) = self.reusable_target.take() {
            let _ = self.send("Target.closeTarget", json!({"targetId": target_id}), None);
        }
        let _ = self.ws.close(None);
        self.engine.close();
    }
}

impl Drop for RenderSession {
    fn drop(&mut self) { self.close(); }
}

/// The CSS rule that applies the contract's margin to the DOCUMENT.
///
/// Chromium's printToPDF margin parameters are IGNORED when the document
/// declares its own `@page` margin: measured with the engine itself, a
/// document that declares a zero page margin and a printToPDF margin of
/// 5mm produced a content shift of 0.000mm. The contract's margin was
/// therefore a silent lie for every document that styles its own page.
///
/// The rule is injected into the staged document, after the document's own
/// styles, and carries `!important`: the contract's margin is the last
/// word. The document's page SIZE is untouched — the CSS cascade merges the
/// two properties independently — so a document that declares its own page
/// size keeps it.
fn margin_rule(job: &RenderJob) -> Option<String> {
    let mm = margin_mm(job).ok().flatten()?;
    Some(format!(
        "\n<style>@page{{margin:{mm:.4}mm !important}}</style>\n"
    ))
}

fn inject_last_style(src: &str, css: &str) -> String {
    let style = format!("<style>{css}</style>");
    let lower = src.to_ascii_lowercase();
    for closing in ["</body", "</html"] {
        if let Some(index) = lower.rfind(closing) {
            return format!("{}{}{}", &src[..index], style, &src[index..]);
        }
    }
    format!("{src}{style}")
}

fn page_size_rule(job: &RenderJob) -> Result<Option<String>, YamPdfError> {
    let Some([width, height]) = size_mm(job)? else { return Ok(None) };
    Ok(Some(format!("@page{{size:{} {};}}", page_css_length(width), page_css_length(height))))
}

/// The base URL of the staged document: the directory the document CAME
/// from.
///
/// Chromium resolves a relative URL against the document's own URL — and the
/// staged document's URL is the temporary directory. So `<img
/// src="./images/logo.png">` looked for the image in the temporary
/// directory, where it does not exist, and the image silently disappeared.
///
/// A `<base href>` points the resolution at the document's own directory:
/// the file's parent for `htmlFile`, the declared `baseDir` for an inline
/// document. Nothing is invented: a document with no known origin gets no
/// base URL, and the current behaviour is kept.
fn document_base_url(job: &RenderJob, source: Option<&PathBuf>) -> Option<String> {
    let dir = match source {
        // The file's own directory: the document's siblings are there.
        Some(path) => path.parent()?.to_path_buf(),
        // An inline document: the directory the caller declared.
        None => PathBuf::from(job.base_dir.as_deref()?),
    };
    let dir = std::fs::canonicalize(&dir).unwrap_or(dir);
    url::Url::from_directory_path(dir).ok().map(String::from)
}

/// The `<base>` tag injected into the staged document.
fn base_tag(base: &str) -> String {
    format!("<base href=\"{}\">", base.replace('&', "&amp;"))
}

/// The opening tag of an element, found by its STRUCTURE.
///
/// The document is not searched for a literal `<head>`: a head in capitals,
/// a head with attributes and a head with a space before the bracket are all
/// heads, and a document that writes them must still get its styles and its
/// base. The returned span is the WHOLE opening tag, so the content can be
/// inserted right after it.
///
/// What is NOT a tag is skipped: a COMMENT (a head that is only mentioned
/// inside one is not the document's head), a doctype, a closing tag, and the
/// text of a `<script>` or a `<style>` element. The end of a tag is found by
/// its QUOTES, so an attribute that holds a `>` does not end the tag in the
/// middle of its value.
fn opening_tag(html: &str, name: &str) -> Option<(usize, usize)> {
    let lower = html.to_ascii_lowercase();
    let bytes = lower.as_bytes();
    let mut at = 0usize;
    while at < bytes.len() {
        let Some(rel) = lower[at..].find('<') else { return None };
        let start = at + rel;
        let after = start + 1;
        // A comment: everything until '-->' is not markup.
        if lower[after..].starts_with("!--") {
            at = match lower[after..].find("-->") {
                Some(end) => after + end + 3,
                None => return None,
            };
            continue;
        }
        // A doctype or a processing instruction: not an element.
        if lower[after..].starts_with('!') || lower[after..].starts_with('?') {
            at = match lower[after..].find('>') {
                Some(end) => after + end + 1,
                None => return None,
            };
            continue;
        }
        // A closing tag: the element is ending, not opening.
        if lower[after..].starts_with('/') {
            at = match lower[after..].find('>') {
                Some(end) => after + end + 1,
                None => return None,
            };
            continue;
        }
        // The name of the element.
        let name_end = after + lower[after..].find(|c: char| !c.is_ascii_alphanumeric())
            .unwrap_or(lower.len() - after);
        let tag_name = &lower[after..name_end];
        // The text of a script or a style element is not markup.
        if tag_name == "script" || tag_name == "style" {
            if let Some(end) = find_element_end(&lower, name_end) {
                at = end;
                continue;
            }
            return None;
        }
        if tag_name == name {
            // The tag ends at the '>' that is NOT inside a quoted value.
            let end = find_tag_end(&lower, name_end)?;
            return Some((start, end));
        }
        // Another element: skip it whole, so its attributes are not read
        // as the name of this one.
        at = match find_tag_end(&lower, name_end) {
            Some(end) => end,
            None => return None,
        };
    }
    None
}

/// The end of a tag: the '>' that closes it, skipping the quoted values of
/// its attributes. An attribute that holds a '>' does not end the tag.
fn find_tag_end(lower: &str, from: usize) -> Option<usize> {
    let bytes = lower.as_bytes();
    let mut at = from;
    let mut quote: Option<u8> = None;
    while at < bytes.len() {
        let byte = bytes[at];
        match quote {
            Some(q) => {
                if byte == q {
                    quote = None;
                }
            }
            None => match byte {
                b'"' | b'\'' => quote = Some(byte),
                b'>' => return Some(at + 1),
                _ => {}
            },
        }
        at += 1;
    }
    None
}

/// The end of an element's TEXT: the closing tag of the element.
fn find_element_end(lower: &str, from: usize) -> Option<usize> {
    let needle = "</";
    let mut at = from;
    while at < lower.len() {
        let rel = lower[at..].find(needle)?;
        let tag_at = at + rel;
        let after = tag_at + needle.len();
        let name_end = after + lower[after..].find(|c: char| !c.is_ascii_alphanumeric())
            .unwrap_or(lower.len() - after);
        if &lower[after..name_end] == "script" || &lower[after..name_end] == "style" {
            return find_tag_end(lower, name_end);
        }
        at = name_end;
    }
    None
}

/// Insert the styles into the document's head, wherever the head is.
///
/// A document that declares its own structure KEEPS it: a head in capitals,
/// a head with attributes and a head with a space before the bracket all get
/// the styles, and a document that declares its html is never wrapped in
/// another one.
fn inject_styles(src: &str, styles: &str) -> String {
    if let Some((_, end)) = opening_tag(src, "head") {
        return format!("{}{styles}{}", &src[..end], &src[end..]);
    }
    if let Some((_, end)) = opening_tag(src, "html") {
        return format!("{}<head>{styles}</head>{}", &src[..end], &src[end..]);
    }
    if let Some((start, _)) = opening_tag(src, "body") {
        // The document declares its own body: the head goes BEFORE it, so
        // the structure the caller wrote is kept.
        return format!("{}<head>{styles}</head>{}", &src[..start], &src[start..]);
    }
    // No structure at all: the document is wrapped in one.
    format!("<!DOCTYPE html><html><head><meta charset=\"utf-8\">{styles}</head><body>{src}</body></html>")
}

/// Insert the base tag as the FIRST thing in the document's head, so it
/// governs every relative reference that follows.
fn inject_base(html: &str, base: &str) -> String {
    let tag = base_tag(base);
    if let Some((_, end)) = opening_tag(html, "head") {
        return format!("{}{}{}", &html[..end], tag, &html[end..]);
    }
    if let Some((_, end)) = opening_tag(html, "html") {
        return format!("{}<head>{tag}</head>{}", &html[..end], &html[end..]);
    }
    if let Some((start, _)) = opening_tag(html, "body") {
        return format!("{}<head>{tag}</head>{}", &html[..start], &html[start..]);
    }
    // No structure at all: the tag goes first, which is still early enough.
    format!("{tag}\n{html}")
}

fn flush_inline_styles(markup: &mut String, inline: &mut String) {
    if inline.is_empty() { return; }
    markup.push_str("<style>");
    markup.push_str(inline);
    markup.push_str("</style>");
    inline.clear();
}

fn push_stylesheet_link(markup: &mut String, url: &url::Url) {
    markup.push_str("<link rel=\"stylesheet\" href=\"");
    markup.push_str(&url.as_str().replace('&', "&amp;").replace('"', "&quot;"));
    markup.push_str("\">");
}

#[derive(Default)]
struct StagedStyles {
    markup: String,
    directory: Option<TempDir>,
    snapshots: StylesheetSnapshots,
}

fn read_stylesheet_snapshot(path: &Path) -> Result<String, YamPdfError> {
    read_source(path, render_source_limits().stylesheet_bytes, "render", "private stylesheet snapshot", IO_ERROR)
}

fn stage_styles(job: &RenderJob, staging: &Path, preserve_origins: bool) -> Result<StagedStyles, YamPdfError> {
    let staging_error = |error| YamPdfError::new(IO_ERROR, "render", format!("stage stylesheet: {error}"));
    let mut staged = StagedStyles::default();
    let mut inline = String::new();
    let mut source_budget = StylesheetSourceBudget::default();
    let mut output_bytes = 0;
    let limits = render_source_limits();
    enforce_render_stylesheet_count(job.styles.len(), "render")?;
    for (index, style) in job.styles.iter().enumerate() {
        let remaining = limits.stylesheet_bytes.min(limits.aggregate_stylesheet_bytes - output_bytes);
        let prepared = prepare_render_stylesheet(style, job.base_dir.as_deref(), job.engine_policy.as_str(), &mut source_budget)?;
        match prepared {
            RenderStylesheet::Inline(css) => {
                enforce_render_source_bytes(css.len(), remaining, "render", "compiled stylesheet")?;
                enforce_render_source_bytes(
                    css.len() + 1, limits.aggregate_stylesheet_bytes - output_bytes, "render", "staged inline stylesheet",
                )?;
                output_bytes += css.len() + 1;
                inline.push_str(&css);
                inline.push('\n');
            }
            RenderStylesheet::External { url, css } => {
                flush_inline_styles(&mut staged.markup, &mut inline);
                if preserve_origins && staged.snapshots.contains_key(url.as_str()) {
                    push_stylesheet_link(&mut staged.markup, &url);
                    continue;
                }
                let css = if preserve_origins { css } else { rebase_stylesheet(css, &url, remaining)? };
                enforce_render_source_bytes(css.len(), remaining, "render", "stylesheet snapshot")?;
                let needs_bom = !preserve_origins && !css.starts_with('\u{feff}');
                let snapshot_bytes = css.len() + if needs_bom { '\u{feff}'.len_utf8() } else { 0 };
                enforce_render_source_bytes(
                    snapshot_bytes, limits.aggregate_stylesheet_bytes - output_bytes, "render", "staged stylesheet snapshot",
                )?;
                output_bytes += snapshot_bytes;
                let directory = if let Some(directory) = &staged.directory {
                    directory
                } else {
                    staged.directory.insert(TempDir::create(staging, "yampdf-css-").map_err(staging_error)?)
                };
                let path = directory.path().join(format!("sheet-{index}.css"));
                let mut file = create_private_file(&path).map_err(staging_error)?;
                // The input was already decoded as UTF-8. Keep that encoding
                // when Chromium opens the independent snapshot.
                if needs_bom {
                    file.write_all("\u{feff}".as_bytes()).map_err(staging_error)?;
                }
                file.write_all(css.as_bytes()).map_err(staging_error)?;
                if preserve_origins {
                    push_stylesheet_link(&mut staged.markup, &url);
                    staged.snapshots.insert(url.into(), path);
                } else {
                    let absolute = std::path::absolute(path).map_err(staging_error)?;
                    let url = url::Url::from_file_path(absolute)
                        .map_err(|_| YamPdfError::new(IO_ERROR, "render", "staged stylesheet path has no file URL"))?;
                    push_stylesheet_link(&mut staged.markup, &url);
                }
            }
        }
    }
    flush_inline_styles(&mut staged.markup, &mut inline);
    Ok(staged)
}

/// Stage a validated render job's HTML and styles before starting the browser.
/// The caller controls the lifetime of the returned file and staging directory.
pub fn stage_html(job: &RenderJob, staging: &PathBuf) -> Result<PathBuf, YamPdfError> {
    stage_document(job, staging, false).map(|staged| staged.html_path)
}

pub(crate) fn stage_render(job: &RenderJob, staging: &Path) -> Result<StagedRender, YamPdfError> {
    stage_document(job, staging, true)
}

fn stage_document(job: &RenderJob, staging: &Path, preserve_stylesheet_origins: bool) -> Result<StagedRender, YamPdfError> {
    let limit = render_source_limits().html_bytes;
    let (src, source_path) = if let Some(f) = &job.html_file {
        let p = resolve_relative(job.base_dir.as_deref(), f);
        let text = read_source(&p, limit, "render", &format!("htmlFile {f}"), RESOURCE_MISSING)?;
        (text, Some(p))
    } else {
        let html = job.html.as_deref().unwrap_or_default();
        enforce_render_source_bytes(html.len(), limit, "render", "html")?;
        (html.to_owned(), None)
    };
    let styles = stage_styles(job, staging, preserve_stylesheet_origins)?;
    // The document's own directory, so its relative resources resolve
    // against it and not against the temporary directory it is staged in.
    let base = document_base_url(job, source_path.as_ref());
    let html = if styles.markup.is_empty() {
        src
    } else {
        // The styles reach the document wherever its head is: a head in
        // capitals, a head with attributes and a head with a space before
        // the bracket are all heads. A document that declares its own
        // structure keeps it: it is never wrapped in another one.
        inject_styles(&src, &styles.markup)
    };
    let html = match &base {
        Some(base) => inject_base(&html, base),
        None => html,
    };
    // Explicit geometry overrides ordinary @page size declarations without
    // changing their margins. The planner checks the emitted size in case
    // a more specific or layered rule still wins.
    let html = match page_size_rule(job)? {
        Some(rule) => inject_last_style(&html, &rule),
        None => html,
    };
    // The contract's margin, applied to the DOCUMENT: it must survive a
    // document that styles its own page, and it must apply when the page
    // size comes from the document's CSS.
    let html = match margin_rule(job) {
        Some(rule) => format!("{html}{rule}"),
        None => html,
    };
    let path = write_staged_document(staging, html.as_bytes())
        .map_err(|error| YamPdfError::new(IO_ERROR, "render", format!("stage write: {error}")))?;
    let stylesheet_directory = if preserve_stylesheet_origins { styles.directory } else {
        if let Some(directory) = styles.directory { directory.release(); }
        None
    };
    Ok(StagedRender { html_path: path, stylesheets: styles.snapshots, _stylesheet_directory: stylesheet_directory })
}

fn write_staged_document(staging: &Path, html: &[u8]) -> io::Result<PathBuf> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    for attempt in 0..64 {
        let path = staging.join(format!("doc-{stamp:x}-{attempt:x}.html"));
        let mut file = match create_private_file(&path) {
            Ok(file) => file,
            Err(error) if error.kind() == ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        };
        if let Err(error) = file.write_all(html) {
            drop(file);
            let _ = std::fs::remove_file(&path);
            return Err(error);
        }
        return Ok(path);
    }
    Err(io::Error::other("cannot allocate a unique staged document"))
}

fn resolve_relative(base_dir: Option<&str>, p: &str) -> PathBuf {
    let path = PathBuf::from(p);
    if path.is_absolute() { return path; }
    match base_dir {
        Some(b) => PathBuf::from(b).join(path),
        None => std::env::current_dir().unwrap_or_default().join(path),
    }
}

/// Effective render options for a staged job. Explicit sizes are staged as
/// generic @page declarations, while CSS-sized documents keep authored
/// geometry. Both are printed using CSS page sizing.
pub fn render_options(job: &RenderJob) -> Result<RenderOptions, YamPdfError> {
    let mm = size_mm(job)?;
    let margin = margin_mm(job)?;
    let prefer_css = true;
    // A margin that does not fit the page would produce a document whose
    // content does not fit: the honest answer is to refuse it.
    if let (Some(margin), Some([w, h])) = (margin, mm) {
        if margin * 2.0 >= w.min(h) {
            return Err(YamPdfError::new(
                "INVALID_INPUT",
                "render",
                format!("margin {margin:.2}mm does not fit a {w:.2}x{h:.2}mm page"),
            ));
        }
    }
    Ok(RenderOptions {
        prefer_css_page_size: prefer_css,
        size_mm: mm,
        margin_mm: margin,
        js: job.js,
        network: job.network,
        wait_for_network: job.wait_for_network,
    })
}

/// Read helper used by the parity tooling (engine stderr drain on failure).
pub fn drain(mut r: impl Read) -> String {
    let mut s = String::new();
    let _ = r.read_to_string(&mut s);
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sheet_probe_and_print_share_one_deadline_and_preserve_the_measurement() {
        let deadline = Instant::now() + Duration::from_secs(10);
        let mut calls = Vec::new();
        let (size, pdf) = print_with_sheet_probe(json!({}), true, deadline, |method, _, limit| {
            assert_eq!(limit, deadline);
            calls.push(method.to_owned());
            Ok(match method {
                "Runtime.evaluate" => json!({"result":{"result":{"value":[100,150]}}}),
                _ => json!({"result":{"data":"pdf"}}),
            })
        }).unwrap();
        assert_eq!(calls, ["Runtime.evaluate", "Page.printToPDF"]);
        assert_eq!(size, Some(json!([100, 150])));
        assert_eq!(pdf["data"], "pdf");
    }

    #[test]
    fn sheet_probe_timeout_or_socket_failure_never_starts_printing() {
        for code in [RENDER_TIMEOUT, ENGINE_UNAVAILABLE] {
            let err = print_with_sheet_probe(json!({}), true, Instant::now() + Duration::from_secs(10), |method, _, _| {
                assert_eq!(method, "Runtime.evaluate");
                Err(YamPdfError::new(code, "render", method))
            }).unwrap_err();
            assert_eq!(err.code, code);
        }
        let err = print_with_sheet_probe(json!({}), false, Instant::now(), |_, _, _| panic!("expired print")).unwrap_err();
        assert_eq!(err.code, RENDER_TIMEOUT);
    }

    #[test]
    fn sheet_probe_rejection_is_optional_but_print_rejection_is_fatal() {
        let deadline = Instant::now() + Duration::from_secs(10);
        let (size, pdf) = print_with_sheet_probe(json!({}), true, deadline, |method, _, _| {
            Ok(match method {
                "Runtime.evaluate" => json!({"error":{"message":"unsupported"}}),
                _ => json!({"result":{"data":"fallback"}}),
            })
        }).unwrap();
        assert_eq!(size, None);
        assert_eq!(pdf["data"], "fallback");
        assert!(print_with_sheet_probe(json!({}), false, deadline, |method, _, _| {
            assert_eq!(method, "Page.printToPDF");
            Ok(json!({"error":{"message":"print failed"}}))
        }).is_err());
    }

    #[test]
    fn stylesheet_snapshot_read_stops_before_encoding_an_oversized_file() {
        let directory = TempDir::create(&std::env::temp_dir(), "yampdf-snapshot-limit-").unwrap();
        let path = directory.path().join("sheet.css");
        std::fs::write(&path, "body { color: red }").unwrap();
        assert_eq!(read_stylesheet_snapshot(&path).unwrap(), "body { color: red }");
        let out = std::fs::OpenOptions::new().write(true).open(&path).unwrap();
        out.set_len(render_source_limits().stylesheet_bytes as u64 + 1).unwrap();
        assert_eq!(read_stylesheet_snapshot(&path).unwrap_err().code, crate::contract::errors_constant::INVALID_INPUT);
    }

    #[test]
    fn stylesheet_snapshots_are_private_to_each_rendered_document() {
        let Some(engine) = crate::engine::engine_service::resolve_engine() else {
            eprintln!("SKIP: no approved engine provisioned");
            return;
        };
        eprintln!("Frozen stylesheet snapshots with {}", engine.display());
        let root = TempDir::create(&std::env::temp_dir(), "yampdf-frozen-stylesheet-spec-").unwrap();
        let source = root.path().join("snapshot #.css");
        let input = json!({
            "contractVersion": 0, "operation": "render", "html": "<main></main>",
            "baseDir": root.path(), "network": false,
            "styles": [{"type": "css", "file": "snapshot #.css"}],
        });
        let crate::contract::job_contract::Job::Render(job) = crate::contract::job_contract::validate_job(&input).unwrap() else {
            panic!("expected a render job");
        };
        let prepare = |content| {
            std::fs::write(&source, format!("main::before{{content:'{content}'}}")).unwrap();
            stage_render(&job, root.path()).unwrap()
        };
        let first = prepare("FrozenFirst");
        let second = prepare("FrozenSecond");
        std::fs::remove_file(&source).unwrap();

        let mut session = RenderSession::start(None, 30_000).unwrap();
        let options = render_options(&job).unwrap();
        for (staged, expected) in [(first, "FrozenFirst"), (second, "FrozenSecond")] {
            let snapshot_path = staged.stylesheets.values().next().unwrap().clone();
            assert!(snapshot_path.exists());
            let pdf = session.render_staged(staged, &options, false).unwrap().pdf;
            let document = lopdf::Document::load_mem(&pdf).unwrap();
            assert!(document.extract_text(&[1]).unwrap().contains(expected));
            assert!(!snapshot_path.exists());
            assert!(session.stylesheet_fetch.is_none());
        }
        session.close();
    }

    #[test]
    fn navigation_readiness_ignores_stale_and_subframe_events_and_preserves_early_phases() {
        let response = json!({"frameId": "main", "loaderId": "current"});
        let navigation = DocumentNavigation::from_response(&response).unwrap();
        let event = |session, frame, loader, name| json!({
            "method": "Page.lifecycleEvent", "sessionId": session,
            "params": {"frameId": frame, "loaderId": loader, "name": name},
        });
        let mut pending = vec![
            event("main-session", "main", "blank", "load"),
            event("main-session", "main", "previous", "load"),
            event("main-session", "subframe", "current", "load"),
            event("different-session", "main", "current", "load"),
            event("main-session", "main", "current", "networkIdle"),
        ];
        assert!(!navigation.consume_event(&mut pending, &["load"], "main-session"));
        pending.push(event("main-session", "main", "current", "load"));
        assert!(navigation.consume_event(&mut pending, &["load"], "main-session"));
        assert!(navigation.consume_event(&mut pending, &["networkIdle"], "main-session"));
        assert!(pending.is_empty());
    }

    #[test]
    fn navigation_readiness_rejects_failed_or_unchanged_document() {
        for response in [
            json!({"frameId": "main", "loaderId": "failed", "errorText": "net::ERR_ABORTED"}),
            json!({"frameId": "main"}),
        ] {
            assert!(DocumentNavigation::from_response(&response).is_err());
        }
    }

    #[cfg(target_os = "linux")]
    const TEST_NAME: &str = "render::render_service::tests::a_child_dies_with_its_parent";

    #[cfg(target_os = "linux")]
    fn alive(pid: u32) -> bool {
        std::fs::read_to_string(format!("/proc/{pid}/stat")).is_ok_and(|stat| {
            stat.rsplit_once(") ")
                .and_then(|(_, fields)| fields.chars().next())
                .is_some_and(|state| !matches!(state, 'Z' | 'X'))
        })
    }

    #[test]
    fn image_evidence_mime_is_ascii_validated_and_byte_bounded() {
        assert_eq!(safe_image_mime(Some("image/png"), 128).as_deref(), Some("image/png"));
        assert_eq!(safe_image_mime(Some("IMAGE/SVG+XML"), 128).as_deref(), Some("image/svg+xml"));
        assert_eq!(safe_image_mime(Some("image/png?token=hidden"), 128), None);
        assert_eq!(safe_image_mime(Some(&format!("image/{}", "a".repeat(128))), 128), None);
        assert_eq!(safe_image_mime(Some("image/png"), 8), None);
    }

    #[cfg(not(windows))]
    #[test]
    fn engine_child_has_only_the_approved_sandbox_helper() {
        let variable = "CHROME_DEVEL_SANDBOX";
        let browser = std::path::Path::new("/example/browser");
        let system_helper = std::path::Path::new("/opt/google/chrome/chrome-sandbox");
        let default = super::engine_command(browser, &[], None);
        let explicit = super::engine_command(browser, &[], Some(system_helper));
        assert_eq!(
            default.get_envs().find(|(key, _)| *key == variable).unwrap().1,
            None,
        );
        assert_eq!(
            explicit.get_envs().find(|(key, _)| *key == variable).unwrap().1,
            Some(system_helper.as_os_str()),
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_child_dies_with_its_parent() {
        if std::env::var("YAMPDF_PDEATHSIG_CHILD").is_ok() {
            // The PRODUCTION spawn: the engine is started by the same helper
            // the render session uses.
            let child = spawn_engine(std::path::Path::new("sleep"), &["30".to_string()], None)
                .expect("the sleeper must start");
            let pid = child.id();
            assert!(alive(pid), "the sleeper must be alive before its parent dies");
            // The parent (this process) exits here: the sleeper must die
            // with it, and the parent checks that from the outside.
            println!("sleeper {pid}");
            std::process::exit(0);
        }
        let exe = std::env::current_exe().unwrap();
        let out = std::process::Command::new("sh")
            .arg("-c")
            .arg("trap '' 25; exec \"$@\"")
            .arg("yampdf-parent-death-test")
            .arg(exe)
            .args(["--exact", TEST_NAME, "--nocapture"])
            .env("YAMPDF_PDEATHSIG_CHILD", "1")
            .output()
            .expect("the child must run");
        let stdout = String::from_utf8_lossy(&out.stdout);
        let pid: u32 = stdout
            .lines()
            .find_map(|l| l.strip_prefix("sleeper "))
            .and_then(|p| p.trim().parse().ok())
            .expect("the child must report the sleeper's pid");
        // The kernel kills the child at the parent's death; the test gives
        // it a moment to be reaped.
        let mut dead = false;
        for _ in 0..50 {
            if !alive(pid) {
                dead = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        assert!(
            dead,
            "the child must die with its parent (the engine would be an orphan)"
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_child_dies_with_its_parent_rejects_an_unexpected_parent_before_exec() {
        use std::os::unix::process::CommandExt;

        let mut command = Command::new("sleep");
        command.arg("0");
        // SAFETY: this uses the production post-fork handler with a PID
        // that differs from the parent spawning this child.
        unsafe {
            command.pre_exec(|| set_parent_death_signal(0));
        }
        let error = command.spawn().expect_err("the executable must not start");
        assert_eq!(error.raw_os_error(), Some(libc::ESRCH));
    }
}
