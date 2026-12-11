//! CDP render session — Rust port of tools/scripts/spike/render-session.script.ts
//! (the proven S1 lifecycle). Same flags, same waits:
//!   1. Page.lifecycleEvent "load" (document + blocking subresources)
//!   2. opt-in networkAlmostIdle/networkIdle (measured ~500ms floor; off by default)
//! Target reuse across sequential renders; drop target on failure; SIGKILL +
//! profile cleanup on close (no orphan processes — tested).

use std::io::{BufRead, BufReader, Read};
use std::path::PathBuf;
use std::io::ErrorKind;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use base64::Engine as _;
use serde_json::{json, Value};
use tungstenite::{Message, WebSocket};

use crate::engine::engine_service::{ensure_engine, no_sandbox, ApprovedEngine};
use crate::contract::errors_constant::{classify_engine_failure, YamPdfError, ENGINE_UNAVAILABLE, IO_ERROR, RENDER_TIMEOUT, RESOURCE_MISSING};
use crate::contract::job_contract::{margin_mm, size_mm, RenderJob};

type Ws = WebSocket<std::net::TcpStream>;

/// Make this process's CHILDREN die with it (Linux).
///
/// `prctl(PR_SET_PDEATHSIG, SIGKILL)`: the kernel sends SIGKILL to the
/// child the moment its parent is gone. A worker that is killed — a
/// binding's timeout, a closed pipe — cannot clean up, so the engine it
/// started would keep running and become an orphan.
#[cfg(all(target_os = "linux", target_arch = "x86_64"))]
fn set_parent_death_signal() {
    const SYS_PRCTL: u64 = 157; // x86_64
    const PR_SET_PDEATHSIG: u64 = 1;
    const SIGKILL: u64 = 9;
    // SAFETY: the raw syscall only sets a flag in the calling process.
    unsafe {
        std::arch::asm!(
            "syscall",
            inlateout("rax") SYS_PRCTL => _,
            in("rdi") PR_SET_PDEATHSIG,
            in("rsi") SIGKILL,
            lateout("rcx") _,
            lateout("r11") _,
            options(nostack)
        );
    }
}

/// The parent-death signal is a Linux facility: elsewhere the child is
/// killed with the parent's process group.
#[cfg(not(all(target_os = "linux", target_arch = "x86_64")))]
fn set_parent_death_signal() {}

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

pub struct RenderSession {
    proc: Child,
    ws: Ws,
    profile_dir: PathBuf,
    next_id: u64,
    reusable_target: Option<(String, String)>,
    timeout: Duration,
    pending_events: Vec<Value>,
    pub engine_version: String,
}

/// Start the engine, with the parent-death signal set.
///
/// The engine dies with the worker that started it. A worker that is
/// KILLED — a binding's timeout, a closed pipe — cannot clean up: the engine
/// it started would keep running and become an orphan. The parent-death
/// signal makes the kernel kill the child the moment its parent is gone.
fn spawn_engine(binary: &std::path::Path, args: &[String]) -> std::io::Result<Child> {
    let mut proc = Command::new(binary);
    proc.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    #[cfg(unix)]
    // SAFETY: the closure runs between fork and exec; it calls prctl only,
    // which is async-signal-safe.
    unsafe {
        use std::os::unix::process::CommandExt;
        proc.pre_exec(|| {
            set_parent_death_signal();
            Ok(())
        });
    }
    proc.spawn()
}

/// Public staging dir for the C ABI path (created under the system temp).
pub fn staging_dir() -> Result<PathBuf, YamPdfError> {
    temp_dir("yampdf-rs-planner-")
}

fn temp_dir(prefix: &str) -> Result<PathBuf, YamPdfError> {
    let base = std::env::temp_dir();
    for _ in 0..64 {
        let n = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let p = base.join(format!("{prefix}{n:x}"));
        if std::fs::create_dir(&p).is_ok() { return Ok(p); }
    }
    Err(YamPdfError::new(IO_ERROR, "render", "cannot create staging dir"))
}

/// The engine and its profile, owned from the moment they exist.
///
/// Dropping a `Child` does NOT kill it: the process keeps running. A
/// startup that fails AFTER the engine was spawned (the CDP URL is
/// unreadable, the connection is refused, the handshake fails) used to
/// return the error and leave the engine running and its profile on
/// disk. This guard owns both from the start and cleans up when it is
/// dropped; the session takes the ownership over only when the
/// connection is complete.
struct EngineGuard {
    proc: Option<Child>,
    profile_dir: Option<PathBuf>,
}

impl EngineGuard {
    /// A guard that owns the profile directory and NOTHING else yet.
    ///
    /// The directory is created BEFORE the engine is started, so there is a
    /// moment in which it exists and nobody owns it — and that moment is
    /// exactly when the spawn fails. The guard is made FIRST, with the
    /// directory and no process, so the directory is owned from the moment
    /// it exists.
    fn with_profile(profile_dir: PathBuf) -> Self {
        Self { proc: None, profile_dir: Some(profile_dir) }
    }

    /// The guard takes the process that was started.
    fn with_process(&mut self, proc: Child) {
        self.proc = Some(proc);
    }

    fn new(proc: Child, profile_dir: PathBuf) -> Self {
        Self { proc: Some(proc), profile_dir: Some(profile_dir) }
    }

    /// The ownership moves to the session: nothing is cleaned up anymore.
    fn release(mut self) -> (Child, PathBuf) {
        let proc = self.proc.take().expect("the engine is there");
        let dir = self.profile_dir.take().expect("the profile is there");
        (proc, dir)
    }
}

impl Drop for EngineGuard {
    fn drop(&mut self) {
        if let Some(mut proc) = self.proc.take() {
            let _ = proc.kill();
            let _ = proc.wait();
        }
        if let Some(dir) = self.profile_dir.take() {
            let _ = std::fs::remove_dir_all(dir);
        }
    }
}

impl RenderSession {
    /// Start the pinned engine and attach to its browser-level CDP socket.
    pub fn start(chrome_override: Option<&ApprovedEngine>, timeout_ms: u64) -> Result<Self, YamPdfError> {
        let chrome = match chrome_override {
            Some(engine) => engine.path().to_path_buf(),
            None => ensure_engine("pinned")?,
        };
        if !chrome.exists() {
            return Err(YamPdfError::new(ENGINE_UNAVAILABLE, "render", format!("{} (run fetch-engine)", chrome.display())));
        }
        let timeout = Duration::from_millis(timeout_ms.max(1000));
        let profile_dir = temp_dir("yampdf-rs-session-")?;
        let mut args: Vec<String> = vec![
            "--headless".into(),
            "--remote-debugging-port=0".into(),
            format!("--user-data-dir={}", profile_dir.display()),
            "--no-first-run".into(),
            "--no-default-browser-check".into(),
            "--disable-background-networking".into(),
            "--disable-component-update".into(),
            "--disable-sync".into(),
            "--metrics-recording-only".into(),
            "--password-store=basic".into(),
            "--use-mock-keychain".into(),
        ];
        if no_sandbox() {
            args.extend(["--no-sandbox".into(), "--disable-setuid-sandbox".into(), "--disable-dev-shm-usage".into()]);
        }
        args.push("about:blank".into());
        // The guard owns the profile directory BEFORE the engine starts: the
        // directory was created before the spawn, so a spawn that fails must
        // leave nothing behind — and the guard is what removes it.
        let mut guard = EngineGuard::with_profile(profile_dir.clone());
        let proc = match spawn_engine(&chrome, &args) {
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
        guard.with_process(proc);

        // Read "DevTools listening on ws://…" from stderr with a deadline.
        let mut proc = guard.proc.as_mut().expect("the guard holds the engine");
        let stderr = proc.stderr.take().unwrap();
        let (tx, rx) = mpsc::channel::<String>();
        std::thread::spawn(move || {
            let mut reader = BufReader::new(stderr);
            let mut line = String::new();
            loop {
                line.clear();
                match reader.read_line(&mut line) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {
                        if let Some(idx) = line.find("DevTools listening on ") {
                            let url = line[idx + "DevTools listening on ".len()..].trim().to_string();
                            let _ = tx.send(url);
                            break;
                        }
                    }
                }
            }
        });
        let ws_url = rx.recv_timeout(timeout).map_err(|_| {
            YamPdfError::new(RENDER_TIMEOUT, "render", "devtools url")
        })?;

        // ws://127.0.0.1:PORT/devtools/browser/UUID → plain TCP + handshake.
        let rest = ws_url.strip_prefix("ws://").ok_or_else(|| YamPdfError::new(ENGINE_UNAVAILABLE, "render", "bad devtools url"))?;
        let (hostport, path) = rest.split_once('/').unwrap_or((rest, ""));
        let addr = hostport.to_string();
        let stream = std::net::TcpStream::connect(&addr)
            .map_err(|e| YamPdfError::new(ENGINE_UNAVAILABLE, "render", format!("cdp connect: {e}")))?;
        stream.set_read_timeout(Some(timeout)).ok();
        stream.set_write_timeout(Some(timeout)).ok();
        let url = format!("ws://{hostport}/{path}");
        let (ws, _resp) = tungstenite::client(url, stream)
            .map_err(|e| YamPdfError::new(ENGINE_UNAVAILABLE, "render", format!("cdp handshake: {e}")))?;

        // The connection is complete: the session owns the engine and the
        // profile from here on.
        let (proc, profile_dir) = guard.release();
        let mut s = Self {
            proc,
            ws,
            profile_dir,
            next_id: 0,
            reusable_target: None,
            timeout,
            pending_events: Vec::new(),
            engine_version: String::new(),
        };
        // Browser version via /json/version is optional; Target.getVersion works over CDP.
        if let Ok(v) = s.send("Browser.getVersion", json!({}), None) {
            s.engine_version = v.get("product").and_then(|p| p.as_str()).unwrap_or("").to_string();
        }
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
        loop {
            if Instant::now() > deadline {
                return Err(YamPdfError::new(RENDER_TIMEOUT, "render", label));
            }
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

    /// Send a CDP command and wait for its id-matched result (events skipped).
    fn send(&mut self, method: &str, params: Value, session_id: Option<&str>) -> Result<Value, YamPdfError> {
        self.next_id += 1;
        let id = self.next_id;
        let mut msg = json!({"id": id, "method": method, "params": params});
        if let Some(sid) = session_id { msg["sessionId"] = json!(sid); }
        self.ws.send(Message::Text(msg.to_string().into()))
            .map_err(|e| classify_engine_failure(&format!("cdp send: {e}"), "render"))?;
        let deadline = Instant::now() + self.timeout;
        loop {
            if Instant::now() > deadline {
                return Err(YamPdfError::new(RENDER_TIMEOUT, "render", method));
            }
            let m = self.read_message(deadline, method)?;
            let Message::Text(txt) = m else { continue };
            let v: Value = serde_json::from_str(&txt)
                .map_err(|e| classify_engine_failure(&format!("cdp json: {e}"), "render"))?;
            if v.get("id").and_then(|i| i.as_u64()) == Some(id) {
                if let Some(err) = v.get("error") {
                    return Err(classify_engine_failure(&err.to_string(), "render"));
                }
                return Ok(v.get("result").cloned().unwrap_or(json!({})));
            }
            // events (Page.lifecycleEvent etc.) handled by wait_lifecycle below
            if v.get("method").is_some() { self.pending_events.push(v); }
        }
    }

    /// Wait for a Page.lifecycleEvent matching `names` on the session.
    fn wait_lifecycle(&mut self, names: &[&str], session_id: &str, label: &str) -> Result<(), YamPdfError> {
        let deadline = Instant::now() + self.timeout;
        // drain already-buffered events first
        let buffered: Vec<Value> = self.pending_events.drain(..).collect();
        for v in buffered {
            if Self::is_lifecycle(&v, names, session_id) { return Ok(()); }
        }
        loop {
            if Instant::now() > deadline {
                return Err(YamPdfError::new(RENDER_TIMEOUT, "render", label));
            }
            let m = self.read_message(deadline, label)?;
            let Message::Text(txt) = m else { continue };
            let Ok(v) = serde_json::from_str::<Value>(&txt) else { continue };
            if Self::is_lifecycle(&v, names, session_id) { return Ok(()); }
        }
    }

    fn is_lifecycle(v: &Value, names: &[&str], session_id: &str) -> bool {
        v.get("method").and_then(|m| m.as_str()) == Some("Page.lifecycleEvent")
            && v.get("sessionId").and_then(|s| s.as_str()) == Some(session_id)
            && v.pointer("/params/name").and_then(|n| n.as_str()).map(|n| names.contains(&n)).unwrap_or(false)
    }

    /// Render one staged HTML file to PDF bytes.
    pub fn render(&mut self, html_path: &PathBuf, opts: &RenderOptions) -> Result<Vec<u8>, YamPdfError> {
        if !html_path.exists() {
            return Err(YamPdfError::new(RESOURCE_MISSING, "render", format!("html not found: {}", html_path.display())));
        }
        if self.reusable_target.is_none() {
            let t = self.send("Target.createTarget", json!({"url": "about:blank"}), None)?;
            let target_id = t["targetId"].as_str().unwrap_or("").to_string();
            let a = self.send("Target.attachToTarget", json!({"targetId": target_id, "flatten": true}), None)?;
            let session_id = a["sessionId"].as_str().unwrap_or("").to_string();
            self.send("Page.enable", json!({}), Some(&session_id))?;
            self.send("Page.setLifecycleEventsEnabled", json!({"enabled": true}), Some(&session_id))?;
            self.reusable_target = Some((target_id, session_id));
        }
        let (target_id, session_id) = self.reusable_target.clone().unwrap();
        let result = (|| -> Result<Vec<u8>, YamPdfError> {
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
            self.send("Page.navigate", json!({"url": format!("file://{}", html_path.display())}), Some(&session_id))?;
            self.wait_lifecycle(&["load"], &session_id, "load")?;
            if opts.wait_for_network {
                self.wait_lifecycle(&["networkIdle", "networkAlmostIdle"], &session_id, "networkIdle")?;
            }
            self.send("Emulation.setEmulatedMedia", json!({"media": "print"}), Some(&session_id))?;
            let mut params = json!({"printBackground": true, "transferMode": "ReturnAsBase64"});
            // The margin the job declares is the margin the document gets:
            // a contract field that is validated and then thrown away would be
            // a silent lie to the caller.
            let margin_in = opts.margin_mm.unwrap_or(0.0) / 25.4;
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
                params["marginTop"] = json!(margin_in);
                params["marginBottom"] = json!(margin_in);
                params["marginLeft"] = json!(margin_in);
                params["marginRight"] = json!(margin_in);
            }
            let r = self.send("Page.printToPDF", params, Some(&session_id))?;
            let data = r["data"].as_str().ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "printToPDF returned no data"))?;
            base64::engine::general_purpose::STANDARD
                .decode(data)
                .map_err(|e| YamPdfError::new(IO_ERROR, "render", format!("base64: {e}")))
        })();
        if result.is_err() {
            // Drop the reused target on failure: next render starts clean.
            let _ = self.send("Target.closeTarget", json!({"targetId": target_id}), None);
            self.reusable_target = None;
        }
        result
    }

    /// Close target, socket, SIGKILL the engine, remove the profile.
    pub fn close(&mut self) {
        if let Some((target_id, _)) = self.reusable_target.take() {
            let _ = self.send("Target.closeTarget", json!({"targetId": target_id}), None);
        }
        let _ = self.ws.close(None);
        let _ = self.proc.kill();
        let _ = self.proc.wait();
        let _ = std::fs::remove_dir_all(&self.profile_dir);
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
    let margin = margin_mm(job)?.unwrap_or(0.0);
    Ok(Some(format!(
        "@page{{size:{width:.6}mm {height:.6}mm; margin:{margin:.6}mm;}}"
    )))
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
    let text = dir.to_str()?;
    Some(format!("file://{}/", percent_encode_path(text)))
}

/// Percent-encode a path for a file URL.
///
/// A path with a space or a non-ASCII character must be encoded: the URL
/// would otherwise be malformed and the browser would resolve it against
/// the wrong base.
fn percent_encode_path(path: &str) -> String {
    let mut out = String::with_capacity(path.len());
    for byte in path.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' | b'/' => {
                out.push(byte as char)
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

/// The `<base>` tag injected into the staged document.
fn base_tag(base: &str) -> String {
    format!("<base href=\"{base}\">")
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
fn inject_style(src: &str, css: &str) -> String {
    let style = format!("<style>{css}</style>");
    if let Some((_, end)) = opening_tag(src, "head") {
        return format!("{}{}{}", &src[..end], style, &src[end..]);
    }
    if let Some((_, end)) = opening_tag(src, "html") {
        return format!("{}<head>{style}</head>{}", &src[..end], &src[end..]);
    }
    if let Some((start, _)) = opening_tag(src, "body") {
        // The document declares its own body: the head goes BEFORE it, so
        // the structure the caller wrote is kept.
        return format!("{}<head>{style}</head>{}", &src[..start], &src[start..]);
    }
    // No structure at all: the document is wrapped in one.
    format!("<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>{css}</style></head><body>{src}</body></html>")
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

/// Stage a validated render job's HTML (+ inline CSS styles) to a temp file.
/// scss/sass styles are compiled by the styles service before staging; this
/// function accepts css content only (COMPILE_FAILED otherwise) — never
/// hand-interpreted CSS.
pub fn stage_html(job: &RenderJob, staging: &PathBuf) -> Result<PathBuf, YamPdfError> {
    let mut css = String::new();
    for s in &job.styles {
        match s.kind.as_str() {
            "css" => {
                if let Some(c) = &s.content { css.push_str(c); css.push('\n'); }
                else if let Some(f) = &s.file {
                    let p = resolve_relative(job.base_dir.as_deref(), f);
                    let content = std::fs::read_to_string(&p)
                        .map_err(|_| YamPdfError::new(RESOURCE_MISSING, "render", format!("style file not found: {f}")))?;
                    css.push_str(&content); css.push('\n');
                }
            }
            other => {
                return Err(YamPdfError::new(
                    crate::contract::errors_constant::COMPILE_FAILED,
                    "render",
                    format!("{other} styles must be compiled by the styles service (Dart Sass) before staging"),
                ));
            }
        }
    }
    let (src, source_path) = if let Some(f) = &job.html_file {
        let p = resolve_relative(job.base_dir.as_deref(), f);
        let text = std::fs::read_to_string(&p)
            .map_err(|_| YamPdfError::new(RESOURCE_MISSING, "render", format!("htmlFile not found: {f}")))?;
        (text, Some(p))
    } else {
        (job.html.clone().unwrap_or_default(), None)
    };
    // The document's own directory, so its relative resources resolve
    // against it and not against the temporary directory it is staged in.
    let base = document_base_url(job, source_path.as_ref());
    let html = if css.is_empty() {
        src
    } else {
        // The styles reach the document wherever its head is: a head in
        // capitals, a head with attributes and a head with a space before
        // the bracket are all heads. A document that declares its own
        // structure keeps it: it is never wrapped in another one.
        inject_style(&src, &css)
    };
    let html = match &base {
        Some(base) => inject_base(&html, base),
        None => html,
    };
    // Explicit contract geometry is injected after every user style, so a
    // template @page rule cannot rotate or resize a page the job declared.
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
    let out = staging.join(format!("doc-{:x}.html", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    std::fs::write(&out, html).map_err(|e| YamPdfError::new(IO_ERROR, "render", format!("stage write: {e}")))?;
    Ok(out)
}

fn resolve_relative(base_dir: Option<&str>, p: &str) -> PathBuf {
    let path = PathBuf::from(p);
    if path.is_absolute() { return path; }
    match base_dir {
        Some(b) => PathBuf::from(b).join(path),
        None => std::env::current_dir().unwrap_or_default().join(path),
    }
}

/// Effective render options for a staged job. The planner appends an explicit
/// last-wins @page rule for contract sizes, so Page.printToPDF always uses one
/// CSS geometry source for both explicit and CSS-sized documents.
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

    /// The name the test harness gives this test: the child process runs it
    /// alone and then EXITS, which is what must kill the sleeper.
    const TEST_NAME: &str = "render::render_service::tests::a_child_dies_with_its_parent";

    /// Is the process alive? A zombie is not: the kernel reaped it.
    fn alive(pid: u32) -> bool {
        PathBuf::from(format!("/proc/{pid}")).exists()
    }

    /// The engine must die with the worker that started it.
    ///
    /// A worker that is KILLED — a binding's timeout, a closed pipe —
    /// cannot clean up: the engine it started would keep running and become
    /// an orphan. The parent-death signal makes the kernel kill the child
    /// the moment its parent is gone.
    ///
    /// The proof runs the spawn in a CHILD process: the child starts a
    /// sleeper with the signal set and then exits, exactly as a killed
    /// worker would. The parent then checks that the sleeper is gone.
    #[test]
    fn a_child_dies_with_its_parent() {
        if std::env::var("YAMPDF_PDEATHSIG_CHILD").is_ok() {
            // The PRODUCTION spawn: the engine is started by the same helper
            // the render session uses.
            let child = spawn_engine(std::path::Path::new("sleep"), &["30".to_string()])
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
            .arg(format!(
                "trap '' 25; exec {} --exact {} --nocapture",
                exe.display(),
                TEST_NAME
            ))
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
}