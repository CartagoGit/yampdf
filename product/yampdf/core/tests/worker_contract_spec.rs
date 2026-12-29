//! Every worker operation checks the contract version.
//!
//! The render operations reach the planner, which checks the version. The
//! operations that answer on their own — the inspection, the merge, the
//! split, the composition — did not, so a client that speaks another
//! version got answers for requests it does not understand.
//!
//! cargo test --release --test worker_contract_spec -- --test-threads=1
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use std::io::{self, Read, Write};
use std::process::{Child, ChildStdin, ChildStdout, Command, ExitStatus, Stdio};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use yampdf::transport::worker_service::handle;

/// The diagnostic a frame carries, when the frame is a refusal.
fn refusal(line: &str) -> (String, String) {
    let frame = handle(line, None);
    // The frame is: 4B BE header length, the JSON header, the payload.
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: Value =
        serde_json::from_slice(&frame[4..4 + len]).expect("the header must be JSON");
    (
        header["code"].as_str().unwrap_or_default().to_string(),
        header["message"].as_str().unwrap_or_default().to_string(),
    )
}

/// A REAL one-page PDF, with a cross-reference table the parser accepts.
///
/// The version is refused BEFORE the document is read, so the document
/// never has to be a real one — except where the test asserts that a job
/// of the right version is ANSWERED.
fn minimal_pdf() -> Vec<u8> {
    minimal_pdf_with_width(612)
}

fn minimal_pdf_with_width(width: usize) -> Vec<u8> {
    // The header comes first: the cross-reference offsets are absolute.
    let mut out: Vec<u8> = b"%PDF-1.4\n".to_vec();
    let mut offsets: Vec<usize> = Vec::new();
    for (index, body) in [
        "<< /Type /Catalog /Pages 2 0 R >>".to_string(),
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>".to_string(),
        format!("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {width} 792] >>"),
    ]
    .iter()
    .enumerate()
    {
        offsets.push(out.len());
        out.extend_from_slice(format!("{} 0 obj\n{}\nendobj\n", index + 1, body).as_bytes());
    }
    let xref_at = out.len();
    out.extend_from_slice(format!("xref\n0 {}\n", offsets.len() + 1).as_bytes());
    out.extend_from_slice(b"0000000000 65535 f \n");
    for offset in &offsets {
        out.extend_from_slice(format!("{:010} 00000 n \n", offset).as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            offsets.len() + 1,
            xref_at
        )
        .as_bytes(),
    );
    out
}

fn successful_payload(job: Value, kind: &str) -> Vec<u8> {
    let frame = handle(&job.to_string(), None);
    let header_end = 4 + u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
    let header: Value = serde_json::from_slice(&frame[4..header_end]).unwrap();
    assert_eq!(header["ok"], true, "{header}");
    assert_eq!(header["kind"], kind, "{header}");
    assert_eq!(header["payloadLength"], frame.len() - header_end, "{header}");
    frame[header_end..].to_vec()
}

const WORKER_FIXTURE_TIMEOUT: Duration = Duration::from_secs(120);
const WORKER_REAP_TIMEOUT: Duration = Duration::from_secs(2);
const STDERR_PREFIX_BYTES: usize = 4 * 1024;

struct WorkerChild {
    child: Option<Child>,
    own_group: bool,
}

impl WorkerChild {
    fn new(child: Child, own_group: bool) -> Self {
        Self { child: Some(child), own_group }
    }

    fn child_mut(&mut self) -> &mut Child {
        self.child.as_mut().expect("owned child has not been reaped")
    }

    fn wait_until(&mut self, deadline: Instant) -> io::Result<ExitStatus> {
        loop {
            if let Some(status) = self.child_mut().try_wait()? {
                self.child = None;
                return Ok(status);
            }
            if Instant::now() >= deadline {
                return Err(io::Error::new(io::ErrorKind::TimedOut, "owned worker did not exit after stdin closed"));
            }
            thread::sleep(Duration::from_millis(5));
        }
    }

    fn kill_and_reap(&mut self) -> bool {
        let Some(mut child) = self.child.take() else { return true; };
        // Signal the private group before reaping its leader, while its PID
        // still identifies the owned group. A descendant can inherit the pipes.
        if self.own_group {
            #[cfg(unix)]
            // SAFETY: this is the group created for this owned child at spawn.
            unsafe { libc::kill(-(child.id() as i32), libc::SIGKILL); }
        }
        let _ = child.kill();
        let deadline = Instant::now() + WORKER_REAP_TIMEOUT;
        loop {
            match child.try_wait() {
                Ok(Some(_)) => return true,
                Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(5)),
                _ => {
                    // An OS-stalled child must not extend the caller's deadline.
                    // Transfer ownership to a reaper, and report the incomplete reap.
                    let _ = thread::Builder::new().spawn(move || child.wait());
                    return false;
                }
            }
        }
    }
}

impl Drop for WorkerChild {
    fn drop(&mut self) {
        let _ = self.kill_and_reap();
    }
}

// Read only available bytes so an inherited pipe cannot strand a reader thread.
#[cfg(unix)]
fn prepare_pipe(pipe: &impl std::os::fd::AsRawFd) -> io::Result<()> {
    let fd = pipe.as_raw_fd();
    // SAFETY: fcntl is applied to an owned, open pipe descriptor.
    let flags = unsafe { libc::fcntl(fd, libc::F_GETFL) };
    if flags == -1 || unsafe { libc::fcntl(fd, libc::F_SETFL, flags | libc::O_NONBLOCK) } == -1 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

trait FixturePipe: Read {
    fn read_available(&mut self, bytes: &mut [u8]) -> io::Result<usize>;
}

#[cfg(unix)]
impl<T: Read + std::os::fd::AsRawFd> FixturePipe for T {
    fn read_available(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        self.read(bytes)
    }
}

#[cfg(windows)]
impl<T: Read + std::os::windows::io::AsRawHandle> FixturePipe for T {
    fn read_available(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        use std::ptr::null_mut;
        use windows_sys::Win32::{Foundation::ERROR_BROKEN_PIPE, System::Pipes::PeekNamedPipe};
        let mut available = 0;
        // SAFETY: the owned pipe has a sole reader; peeking bounds the read.
        if unsafe { PeekNamedPipe(self.as_raw_handle(), null_mut(), 0, null_mut(), &mut available, null_mut()) } == 0 {
            let error = io::Error::last_os_error();
            return if error.raw_os_error() == Some(ERROR_BROKEN_PIPE as i32) { Ok(0) } else { Err(error) };
        }
        if available == 0 { return Err(io::ErrorKind::WouldBlock.into()); }
        let count = bytes.len().min(available as usize);
        self.read(&mut bytes[..count])
    }
}

struct DeadlineReader<R> {
    pipe: R,
    deadline: Instant,
    phase: Arc<Mutex<&'static str>>,
}

impl<R> DeadlineReader<R> {
    fn set_phase(&self, phase: &'static str) {
        *self.phase.lock().unwrap() = phase;
    }
}

impl<R: FixturePipe> Read for DeadlineReader<R> {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        if bytes.is_empty() { return Ok(0); }
        loop {
            if Instant::now() >= self.deadline {
                return Err(io::Error::new(io::ErrorKind::TimedOut, "worker pipe deadline exceeded"));
            }
            match self.pipe.read_available(bytes) {
                Err(error) if error.kind() == io::ErrorKind::WouldBlock => thread::sleep(Duration::from_millis(2)),
                Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
                result => return result,
            }
        }
    }
}

struct DeadlineWriter {
    pipe: ChildStdin,
    deadline: Instant,
}

impl Write for DeadlineWriter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        loop {
            if Instant::now() >= self.deadline {
                return Err(io::Error::new(io::ErrorKind::TimedOut, "worker request deadline exceeded"));
            }
            match self.pipe.write(bytes) {
                Err(error) if error.kind() == io::ErrorKind::WouldBlock => thread::sleep(Duration::from_millis(2)),
                Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
                result => return result,
            }
        }
    }

    fn flush(&mut self) -> io::Result<()> {
        self.pipe.flush()
    }
}

#[derive(Debug)]
struct WorkerFixtureFailure {
    reason: String,
    phase: &'static str,
    stderr: Vec<u8>,
    pid: u32,
    child_reaped: bool,
}

impl std::fmt::Display for WorkerFixtureFailure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} during {}; worker PID {} reaped: {}\nworker stderr (capped prefix): {}", self.reason, self.phase, self.pid, self.child_reaped, String::from_utf8_lossy(&self.stderr))
    }
}

fn run_owned_worker_fixture<T: Send + 'static>(
    mut command: Command,
    timeout: Duration,
    initial_phase: &'static str,
    scenario: impl FnOnce(DeadlineWriter, DeadlineReader<ChildStdout>) -> T + Send + 'static,
) -> Result<T, WorkerFixtureFailure> {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    let child = command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped())
        .spawn().expect("spawn owned worker fixture");
    let pid = child.id();
    let mut child = WorkerChild::new(child, cfg!(unix));
    let stdin = child.child_mut().stdin.take().expect("piped fixture stdin");
    let stdout = child.child_mut().stdout.take().expect("piped fixture stdout");
    let stderr = child.child_mut().stderr.take().expect("piped fixture stderr");
    #[cfg(unix)]
    {
        prepare_pipe(&stdin).expect("nonblocking fixture stdin");
        prepare_pipe(&stdout).expect("nonblocking fixture stdout");
        prepare_pipe(&stderr).expect("nonblocking fixture stderr");
    }
    let deadline = Instant::now() + timeout;
    let phase = Arc::new(Mutex::new(initial_phase));
    let diagnostics = Arc::new(Mutex::new(Vec::new()));
    let (diagnostic_done, diagnostic_result) = mpsc::channel();
    let mut stderr = DeadlineReader { pipe: stderr, deadline, phase: Arc::clone(&phase) };
    let captured = Arc::clone(&diagnostics);
    thread::spawn(move || {
        let mut chunk = [0; 1024];
        let result = loop {
            match stderr.read(&mut chunk) {
                Ok(0) => break Ok(()),
                Ok(count) => {
                    let mut prefix = captured.lock().unwrap();
                    let keep = count.min(STDERR_PREFIX_BYTES - prefix.len());
                    prefix.extend_from_slice(&chunk[..keep]);
                }
                Err(error) => break Err(error),
            }
        };
        let _ = diagnostic_done.send(result);
    });
    let (driver_done, driver_result) = mpsc::channel();
    let stdout = DeadlineReader { pipe: stdout, deadline, phase: Arc::clone(&phase) };
    let stdin = DeadlineWriter { pipe: stdin, deadline };
    thread::spawn(move || {
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| scenario(stdin, stdout)));
        let _ = driver_done.send(result);
    });

    let remaining = || deadline.saturating_duration_since(Instant::now());
    let result = (|| {
        let value = match driver_result.recv_timeout(remaining()) {
            Ok(Ok(value)) => value,
            Ok(Err(payload)) => {
                let detail = payload.downcast_ref::<String>().map(String::as_str)
                    .or_else(|| payload.downcast_ref::<&str>().copied()).unwrap_or("worker scenario panicked");
                return Err(detail.to_owned());
            }
            Err(error) => return Err(format!("worker scenario deadline or disconnect: {error}")),
        };
        // Do not reap the leader before both output pipes are finished: it may
        // have left a descendant holding stderr. The private group remains ours.
        *phase.lock().unwrap() = "worker stderr completion";
        match diagnostic_result.recv_timeout(remaining()) {
            Ok(Ok(())) => {}
            Ok(Err(error)) => return Err(format!("worker stderr did not finish: {error}")),
            Err(error) => return Err(format!("worker stderr completion deadline or disconnect: {error}")),
        }
        *phase.lock().unwrap() = "worker exit";
        match child.wait_until(deadline) {
            Ok(status) if status.success() => Ok(value),
            Ok(status) => Err(format!("owned worker exited with {status}")),
            Err(error) => Err(error.to_string()),
        }
    })();
    result.map_err(|reason| {
        let phase = *phase.lock().unwrap();
        let child_reaped = child.kill_and_reap();
        // Give the diagnostic reader a bounded chance to collect the last bytes
        // after termination; never join a thread that may still own a pipe.
        let _ = diagnostic_result.recv_timeout(Duration::from_millis(100));
        WorkerFixtureFailure {
            reason,
            phase,
            stderr: diagnostics.lock().unwrap().clone(),
            pid,
            child_reaped,
        }
    })
}

struct WorkerTestDirectory(std::path::PathBuf);

impl Drop for WorkerTestDirectory {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn request_worker(
    stdin: &mut DeadlineWriter,
    stdout: &mut DeadlineReader<ChildStdout>,
    job: Value,
    frame_count: usize,
    kind: &str,
) -> Vec<Vec<u8>> {
    stdout.set_phase("write worker request");
    writeln!(stdin, "{job}").expect("write one worker request");
    stdin.flush().expect("flush worker request");
    (0..frame_count)
        .map(|_| {
            stdout.set_phase("worker frame header length");
            let mut length = [0; 4];
            stdout.read_exact(&mut length).expect("worker frame header length");
            let header_len = u32::from_be_bytes(length) as usize;
            assert!(header_len > 0 && header_len <= 64 * 1024, "bounded worker header");
            stdout.set_phase("worker frame header");
            let mut header_bytes = vec![0; header_len];
            stdout.read_exact(&mut header_bytes).expect("worker frame header");
            let header: Value = serde_json::from_slice(&header_bytes).expect("worker JSON header");
            assert_eq!(header["ok"], true, "{header}");
            assert_eq!(header["kind"], kind, "{header}");
            let payload_len = header["payloadLength"].as_u64().expect("worker payload length") as usize;
            assert!(payload_len <= 16 * 1024 * 1024, "bounded test PDF payload");
            stdout.set_phase("worker frame payload");
            let mut payload = vec![0; payload_len];
            stdout.read_exact(&mut payload).expect("worker frame payload");
            payload
        })
        .collect()
}

fn refuse_worker(stdin: &mut DeadlineWriter, stdout: &mut DeadlineReader<ChildStdout>, job: Value) -> Value {
    stdout.set_phase("write worker request");
    writeln!(stdin, "{job}").expect("write one worker request");
    stdin.flush().expect("flush worker request");
    stdout.set_phase("worker refusal header length");
    let mut length = [0; 4];
    stdout.read_exact(&mut length).expect("worker refusal header length");
    let header_len = u32::from_be_bytes(length) as usize;
    assert!(header_len > 0 && header_len <= 64 * 1024, "bounded worker header");
    stdout.set_phase("worker refusal header");
    let mut header_bytes = vec![0; header_len];
    stdout.read_exact(&mut header_bytes).expect("worker refusal header");
    let header: Value = serde_json::from_slice(&header_bytes).expect("worker JSON header");
    assert_eq!(header["ok"], false, "{header}");
    assert_eq!(header["payloadLength"].as_u64().unwrap_or(0), 0, "refusal has no PDF payload");
    header
}

#[test]
fn owned_worker_fixture_bounds_silent_child_and_reaps_it() {
    let started = Instant::now();
    let failure = run_owned_worker_fixture(
        Command::new(env!("CARGO_BIN_EXE_yampdf-worker")),
        Duration::from_millis(250),
        "silent worker response",
        |stdin, mut stdout| {
            let mut byte = [0; 1];
            // With stdin still open and no request, the worker remains silent.
            let read = stdout.read(&mut byte).expect("read silent worker stdout");
            drop(stdin);
            assert_eq!(read, 0, "silent worker writes no output");
        },
    ).expect_err("the silent worker must exceed the deadline");
    assert_eq!(failure.phase, "silent worker response", "{failure}");
    assert!(failure.child_reaped, "{failure}");
    assert!(started.elapsed() < Duration::from_secs(3), "{failure}");
}

#[cfg(target_os = "linux")]
#[test]
fn owned_worker_fixture_bounds_inherited_stderr_and_caps_diagnostics() {
    let directory = repeat_test_directory();
    let descendant = directory.0.join("descendant.pid");
    let mut command = Command::new("/bin/sh");
    command.args(["-c", r#"
        i=0
        while [ "$i" -lt 5000 ]; do printf x >&2; i=$((i + 1)); done
        printf 'beyond the diagnostic cap' >&2
        sleep 30 </dev/null >/dev/null &
        printf '%s' "$!" > "$YAMPDF_FIXTURE_DESCENDANT"
        exit 0
    "#]).env("YAMPDF_FIXTURE_DESCENDANT", &descendant);
    let started = Instant::now();
    let failure = run_owned_worker_fixture(command, Duration::from_millis(500), "fixture stdout EOF", |stdin, mut stdout| {
        drop(stdin);
        assert_eq!(stdout.read(&mut [0; 1]).unwrap(), 0);
    }).expect_err("an inherited stderr pipe must exceed the deadline");
    assert_eq!(failure.phase, "worker stderr completion", "{failure}");
    assert_eq!(failure.stderr.len(), STDERR_PREFIX_BYTES);
    assert!(failure.stderr.iter().all(|byte| *byte == b'x'));
    assert!(failure.child_reaped, "{failure}");
    assert!(started.elapsed() < Duration::from_secs(3), "{failure}");
    assert!(!std::path::Path::new(&format!("/proc/{}", failure.pid)).exists(), "leader was not reaped");
    let descendant_pid = std::fs::read_to_string(descendant).unwrap();
    let stat = format!("/proc/{descendant_pid}/stat");
    let deadline = Instant::now() + Duration::from_secs(1);
    loop {
        let running = std::fs::read_to_string(&stat).ok().and_then(|line| {
            line.rsplit_once(") ")?.1.split_whitespace().next().map(|state| state != "Z")
        }).unwrap_or(false);
        if !running { break; }
        assert!(Instant::now() < deadline, "owned descendant still running after fixture timeout");
        thread::sleep(Duration::from_millis(5));
    }
}

#[cfg(unix)]
#[test]
fn owned_worker_fixture_bounds_exit_after_both_pipes_close() {
    let mut command = Command::new("/bin/sh");
    command.args(["-c", "exec >/dev/null 2>/dev/null; exec sleep 30"]);
    let started = Instant::now();
    let failure = run_owned_worker_fixture(
        command,
        Duration::from_millis(250),
        "fixture stdout EOF",
        |stdin, mut stdout| {
            drop(stdin);
            assert_eq!(stdout.read(&mut [0; 1]).unwrap(), 0);
        },
    ).expect_err("a worker must exit after closing its pipes");
    assert_eq!(failure.phase, "worker exit", "{failure}");
    assert!(failure.child_reaped, "{failure}");
    assert!(started.elapsed() < Duration::from_secs(3), "{failure}");
}

#[test]
fn inline_merge_and_inspect_match_the_path_baseline_in_exact_source_order() {
    let sources = [minimal_pdf_with_width(400), minimal_pdf()];
    let dir = std::env::temp_dir().join(format!("yampdf-worker-inline-{}", std::process::id()));
    std::fs::create_dir(&dir).unwrap();
    let paths = [dir.join("first.pdf"), dir.join("second.pdf")];
    for (path, bytes) in paths.iter().zip(&sources) {
        std::fs::write(path, bytes).unwrap();
    }
    let expected = successful_payload(json!({"contractVersion": 0, "operation": "merge", "inputs": paths}), "pdf");
    std::fs::remove_dir_all(&dir).unwrap();

    let inline = sources.iter().map(|bytes| STANDARD.encode(bytes)).collect::<Vec<_>>();
    let output = successful_payload(json!({"contractVersion": 0, "operation": "merge", "inputsBase64": inline}), "pdf");
    assert_eq!(output, expected);
    let inspected = successful_payload(json!({"contractVersion": 0, "operation": "inspect", "bytesBase64": STANDARD.encode(output)}), "json");
    let info: Value = serde_json::from_slice(&inspected).unwrap();
    assert_eq!(info["pages"], 2);
    assert_eq!(info["encrypted"], false);
    assert_eq!(info["boxesMm"][0]["w"], 141.111);
    assert_eq!(info["boxesMm"][1]["w"], 215.9);
    assert!(!dir.exists());
}

#[test]
fn malformed_inline_pdf_emits_only_a_diagnostic_frame() {
    let inputs = [STANDARD.encode(minimal_pdf()), STANDARD.encode("synthetic invalid PDF")];
    let job = json!({"contractVersion": 0, "operation": "merge", "inputsBase64": inputs}).to_string();
    let frame = handle(&job, None);
    let header_end = 4 + u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
    assert_eq!(frame.len(), header_end);
    let header: Value = serde_json::from_slice(&frame[4..header_end]).unwrap();
    assert_eq!(header["code"], "PDF_INVALID");
    assert!(header["message"].as_str().unwrap().contains("input 1"));
    assert!(!header["message"].as_str().unwrap().contains("synthetic invalid PDF"));
}

#[test]
fn binary_merge_can_emit_inspection_after_the_exact_pdf() {
    let inputs = [STANDARD.encode(minimal_pdf_with_width(400)), STANDARD.encode(minimal_pdf())];
    let mut job = json!({"contractVersion": 0, "operation": "merge", "inputsBase64": inputs});
    let pdf = successful_payload(job.clone(), "pdf");
    let inspection = successful_payload(json!({
        "contractVersion": 0, "operation": "inspect", "bytesBase64": STANDARD.encode(&pdf)
    }), "json");
    job["includeInspection"] = json!(true);
    let response = handle(&job.to_string(), None);
    let pdf_header_end = 4 + u32::from_be_bytes(response[..4].try_into().unwrap()) as usize;
    let pdf_header: Value = serde_json::from_slice(&response[4..pdf_header_end]).unwrap();
    assert_eq!(pdf_header["kind"], "pdf");
    let pdf_end = pdf_header_end + pdf_header["payloadLength"].as_u64().unwrap() as usize;
    assert_eq!(&response[pdf_header_end..pdf_end], pdf);
    let second = &response[pdf_end..];
    let info_header_end = 4 + u32::from_be_bytes(second[..4].try_into().unwrap()) as usize;
    let info_header: Value = serde_json::from_slice(&second[4..info_header_end]).unwrap();
    assert_eq!(info_header["kind"], "json");
    assert_eq!(info_header["payloadLength"], second.len() - info_header_end);
    assert_eq!(&second[info_header_end..], inspection);
}

#[test]
fn binary_merge_reports_work_only_when_requested() {
    let source = minimal_pdf();
    let mut job = json!({
        "contractVersion": 0,
        "operation": "merge",
        "inputsBase64": [STANDARD.encode(&source)],
    });
    let pdf = successful_payload(job.clone(), "pdf");
    job["includeMergeMetrics"] = json!(true);
    let (code, message) = refusal(&job.to_string());
    assert_eq!(code, "INVALID_INPUT");
    assert!(message.contains("includeInspection"));

    job["includeInspection"] = json!(true);
    let read = |job: &Value| {
        let request = job.to_string();
        let response = handle(&request, None);
        let mut frames = response.as_slice();
        let mut payload = |kind| {
            let header_len = u32::from_be_bytes(frames[..4].try_into().unwrap()) as usize;
            let header: Value = serde_json::from_slice(&frames[4..4 + header_len]).unwrap();
            assert_eq!(header["kind"], kind, "{header}");
            let length = header["payloadLength"].as_u64().unwrap() as usize;
            let (bytes, remaining) = frames[4 + header_len..].split_at(length);
            frames = remaining;
            bytes
        };
        let merged = payload("pdf");
        let inspection: Value = serde_json::from_slice(payload("json")).unwrap();
        assert!(frames.is_empty());
        (request.len(), merged.to_vec(), inspection)
    };
    let (request_bytes, merged, mut inspection) = read(&job);
    assert_eq!(merged, pdf);
    let metrics = inspection.as_object_mut().unwrap().remove("mergeMetrics").unwrap();
    assert_eq!(metrics["requestBytes"], request_bytes);
    assert_eq!(metrics["outputBytes"], merged.len());
    assert_eq!(metrics["decodedBytes"], source.len());
    assert_eq!(metrics["decodedDocuments"], 1);
    assert_eq!(metrics["sourcePages"], 1);
    assert_eq!(metrics["sourceObjectIds"], 3);
    assert_eq!(metrics["importedObjects"], 3);
    assert_eq!(metrics["remappedReferences"], 3);
    let graph = |field: &str| metrics[field].as_u64().unwrap();
    let retained = graph("estimatedPeakRetainedGraphBytes");
    for field in ["cumulativeEstimatedParsedGraphBytes", "estimatedOutputGraphBytes"] {
        assert!(graph(field) > 0 && graph(field) <= retained, "{metrics}");
    }
    job["includeMergeMetrics"] = json!(false);
    assert_eq!(read(&job).2, inspection);
}

/// The operations that answer on their own, with a body that does not need
/// the engine: the inspection of a file that exists.
fn a_job_per_operation() -> Vec<(&'static str, String)> {
    let dir = std::env::temp_dir().join(format!("yampdf-worker-contract-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the temp dir must exist");
    let pdf = dir.join("doc.pdf");
    std::fs::write(&pdf, minimal_pdf()).expect("the file must be written");
    let path = pdf.to_string_lossy().to_string();
    vec![
        ("inspect", json!({"contractVersion":0,"operation":"inspect","inputs":[path.clone()]}).to_string()),
        ("merge", json!({"contractVersion":0,"operation":"merge","inputs":[path.clone()]}).to_string()),
        ("split", json!({"contractVersion":0,"operation":"split","inputs":[path.clone()],"ranges":["1"]}).to_string()),
        ("compose", json!({"contractVersion":0,"operation":"compose","inputs":[path.clone()],"sheet":"A4"}).to_string()),
        ("render", json!({"contractVersion":0,"operation":"render","html":"<p>x</p>"}).to_string()),
        ("renderBatch", json!({"contractVersion":0,"operation":"renderBatch","documents":[{"html":"<p>x</p>"}]}).to_string()),
        ("repeat", json!({"contractVersion":0,"operation":"repeat","html":"<p>x</p>","repeat":{"count":2}}).to_string()),
    ]
}

#[test]
fn a_job_of_another_version_is_refused_by_every_operation() {
    for (op, job) in a_job_per_operation() {
        // The same job, speaking another version.
        let mut wrong: Value = serde_json::from_str(&job).expect("the job must be JSON");
        wrong["contractVersion"] = json!(999);
        let (code, message) = refusal(&wrong.to_string());
        assert_eq!(
            code, "INVALID_INPUT",
            "the {op} operation must refuse a job of another version, not answer it"
        );
        assert!(
            message.contains("contractVersion"),
            "the refusal must name what is wrong: {message}"
        );
        // And a job that declares NO version is refused too: the caller
        // did not say which language it speaks.
        let mut none: Value = serde_json::from_str(&job).expect("the job must be JSON");
        none.as_object_mut().expect("the job must be an object").remove("contractVersion");
        let (code, _) = refusal(&none.to_string());
        assert_eq!(
            code, "INVALID_INPUT",
            "the {op} operation must refuse a job that declares no version"
        );
    }
}

#[test]
fn a_job_of_the_right_version_is_answered() {
    // The check must not refuse the jobs the bindings send: the inspection
    // of a real file answers with the inspection, whatever it holds.
    let dir = std::env::temp_dir().join(format!("yampdf-worker-contract-ok-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("the temp dir must exist");
    let pdf = dir.join("doc.pdf");
    std::fs::write(&pdf, minimal_pdf()).expect("the file must be written");
    let path = pdf.to_string_lossy().to_string();
    let job = json!({"contractVersion":0,"operation":"inspect","inputs":[path]}).to_string();
    let frame = handle(&job, None);
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: Value =
        serde_json::from_slice(&frame[4..4 + len]).expect("the header must be JSON");
    assert_eq!(
        header["ok"].as_bool(),
        Some(true),
        "a job of the right version must be answered, not refused: {header}"
    );
}

#[test]
fn the_save_is_a_transport_operation_and_declares_no_version() {
    // The save carries bytes and a path, not a job: it declares no
    // version, and the check must not refuse it for that.
    let frame = handle(
        &json!({"operation":"save","path":"/tmp/yampdf-worker-contract-save.pdf","bytesBase64":""}).to_string(),
        None,
    );
    let len = u32::from_be_bytes([frame[0], frame[1], frame[2], frame[3]]) as usize;
    let header: Value =
        serde_json::from_slice(&frame[4..4 + len]).expect("the header must be JSON");
    // The save itself fails (the bytes are empty), but it must NOT fail
    // with a refusal about the contract version.
    if header["ok"].as_bool() == Some(false) {
        let message = header["message"].as_str().unwrap_or_default();
        assert!(
            !message.contains("contractVersion"),
            "the save must not be refused for the contract version: {message}"
        );
    }
}

#[test]
fn save_requires_a_boolean_overwrite_when_present() {
    let root = std::env::temp_dir().join(format!("yampdf-save-worker-{}", std::process::id()));
    std::fs::create_dir(&root).expect("create save fixture directory");
    let path = root.join("unchanged.pdf");
    std::fs::write(&path, b"original bytes").unwrap();
    let pdf = minimal_pdf();

    for value in [json!("false"), json!(null), json!(0)] {
        let request = json!({
            "operation": "save",
            "path": path,
            "bytesBase64": STANDARD.encode(&pdf),
            "overwrite": value,
        });
        assert_eq!(
            refusal(&request.to_string()),
            ("INVALID_INPUT".to_string(), "overwrite must be boolean".to_string())
        );
        assert_eq!(std::fs::read(&path).unwrap(), b"original bytes");
    }

    let mut request = json!({
        "operation": "save",
        "path": path,
        "bytesBase64": STANDARD.encode(&pdf),
    });
    let missing = refusal(&request.to_string());
    request["overwrite"] = json!(false);
    assert_eq!(refusal(&request.to_string()), missing);
    assert_eq!(std::fs::read(&path).unwrap(), b"original bytes");
    request["overwrite"] = json!(true);
    successful_payload(request, "json");
    assert_eq!(std::fs::read(&path).unwrap(), pdf);
    std::fs::remove_dir_all(&root).unwrap();
}

fn repeat_test_directory() -> WorkerTestDirectory {
    let nonce = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let dir = WorkerTestDirectory(std::env::temp_dir().join(format!(
        "yampdf-file-repeat-worker-{}-{nonce}", std::process::id(),
    )));
    std::fs::create_dir(&dir.0).unwrap();
    dir
}

fn two_page_file_repeat(output: &std::path::Path, copies: usize) -> Value {
    json!({
        "contractVersion": 0,
        "operation": "repeat",
        "html": "<main>First source page</main><main>Second source page</main>",
        "styles": [{"type":"css", "content":"@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}main+main{break-before:page}"}],
        "size": ["20mm","12mm"],
        "repeat": {"count": copies, "allowLargeOutput": true},
        "outputPath": output,
    })
}

fn one_repeat_worker_request(job: Value, kind: &str) -> Vec<u8> {
    one_repeat_worker_request_with_timeout(job, kind, WORKER_FIXTURE_TIMEOUT)
}

fn one_repeat_worker_request_with_timeout(job: Value, kind: &str, timeout: Duration) -> Vec<u8> {
    let kind = kind.to_owned();
    let command = Command::new(env!("CARGO_BIN_EXE_yampdf-worker"));
    run_owned_worker_fixture(command, timeout, "repeat request", move |mut stdin, mut stdout| {
        let frame = request_worker(&mut stdin, &mut stdout, job, 1, &kind).remove(0);
        drop(stdin);
        stdout.set_phase("repeat frame EOF");
        let mut extra = [0; 1];
        assert_eq!(stdout.read(&mut extra).expect("bounded repeat EOF"), 0, "a repeat request returned an extra frame");
        frame
    }).unwrap_or_else(|failure| panic!("{failure}"))
}

#[test]
fn file_repeat_checks_opt_in_count_and_budgets_before_rendering_or_writing() {
    let directory = repeat_test_directory();
    let output = directory.0.join("not-created.pdf");
    let request = two_page_file_repeat(&output, 2);
    let cases: [(&str, Value, &str); 7] = [
        ("outputPath", json!(""), "outputPath"),
        ("outputPath", json!("invalid\0path"), "outputPath"),
        ("deadlineMs", json!(600001), "deadlineMs"),
        ("overwrite", json!("yes"), "overwrite"),
        ("includeImageEvidence", json!(true), "includeImageEvidence"),
        ("repeat", json!({"count": 2, "allowLargeOutput": "yes"}), "allowLargeOutput"),
        ("repeat", json!({"count": 500001, "allowLargeOutput": true}), "page limit"),
    ];
    for (field, invalid, expected) in cases {
        let mut job = request.clone();
        job[field] = invalid;
        let (code, message) = refusal(&job.to_string());
        assert_eq!(code, "INVALID_INPUT", "{message}");
        assert!(message.contains(expected), "{message}");
    }
    let missing_path = {
        let mut job = request.clone();
        job.as_object_mut().unwrap().remove("outputPath");
        job
    };
    assert!(refusal(&missing_path.to_string()).1.contains("outputPath"));
    let mut default_count = request.clone();
    default_count["repeat"] = json!({"count": 200000});
    default_count.as_object_mut().unwrap().remove("outputPath");
    let (code, message) = refusal(&default_count.to_string());
    assert_eq!(code, "INVALID_INPUT");
    for expected in ["200000", "100000", "repeat.allowLargeOutput:true", "outputPath"] {
        assert!(message.contains(expected), "{message}");
    }
    let mut default_with_path = request;
    default_with_path["repeat"] = json!({"count": 2, "allowLargeOutput": false});
    assert!(refusal(&default_with_path.to_string()).1.contains("require opt-in"));
    assert!(!output.exists());
}

#[test]
fn a_pre_cancelled_file_repeat_leaves_the_existing_output() {
    use std::sync::atomic::AtomicBool;
    use yampdf::transport::worker_service::handle_with_repeat_cancellation;
    let directory = repeat_test_directory();
    let output = directory.0.join("previous.pdf");
    let previous = minimal_pdf();
    std::fs::write(&output, &previous).unwrap();
    let mut job = two_page_file_repeat(&output, 2);
    job["overwrite"] = json!(true);
    let frame = handle_with_repeat_cancellation(&job.to_string(), None, &AtomicBool::new(true));
    let diagnostic: Value = serde_json::from_slice(&frame[4..]).unwrap();
    assert_eq!(diagnostic["code"], "CANCELLED", "{diagnostic}");
    assert_eq!(std::fs::read(&output).unwrap(), previous);
    assert_eq!(std::fs::read_dir(&directory.0).unwrap().count(), 1);
}

#[test]
fn real_worker_file_repeat_returns_one_json_receipt_and_default_repeat_returns_pdf() {
    let directory = repeat_test_directory();
    let output = directory.0.join("repeat.pdf");
    let job = two_page_file_repeat(&output, 2);
    let payload = one_repeat_worker_request(job.clone(), "json");
    let receipt: Value = serde_json::from_slice(&payload).unwrap();
    assert_eq!(
        std::path::Path::new(receipt["path"].as_str().unwrap()),
        output.canonicalize().unwrap(),
    );
    assert_eq!(receipt["pages"], 4);
    assert_eq!(receipt["copies"], 2);
    assert_eq!(receipt["byteLength"], output.metadata().unwrap().len());
    let bytes = std::fs::read(&output).unwrap();
    let info = yampdf::pdf_service::inspect(&bytes, "repeat test").unwrap();
    assert_eq!(info.pages, 4);
    assert_eq!(receipt["sourceBoxesComplete"], true);
    let source_boxes = receipt["sourceBoxesMm"].as_array().unwrap();
    assert_eq!(source_boxes.len(), 1);
    assert_eq!(source_boxes[0]["pages"], 2);
    assert!((source_boxes[0]["width"].as_f64().unwrap() - info.boxes_mm[0].0).abs() < 0.001);
    assert!((source_boxes[0]["height"].as_f64().unwrap() - info.boxes_mm[0].1).abs() < 0.001);

    let (code, message) = refusal(&job.to_string());
    assert_eq!(code, "IO_ERROR");
    assert!(message.contains("refusing to overwrite"), "{message}");
    assert_eq!(std::fs::read(&output).unwrap(), bytes);

    let mut byte_job = job;
    byte_job["repeat"] = json!({"count": 2, "allowLargeOutput": false});
    byte_job.as_object_mut().unwrap().remove("outputPath");
    let pdf = one_repeat_worker_request(byte_job, "pdf");
    assert_eq!(yampdf::pdf_service::inspect(&pdf, "repeat test").unwrap().pages, 4);
    assert_eq!(std::fs::read(&output).unwrap(), bytes);
}

#[test]
fn worker_repeat_keeps_chromium_named_links_inside_each_copy() {
    let directory = repeat_test_directory();
    let output = directory.0.join("repeat-links.pdf");
    let mut job = two_page_file_repeat(&output, 2);
    job["html"] = json!("<main><a href=\"#details\">Details</a></main><main id=\"details\">Details</main>");

    let receipt: Value = serde_json::from_slice(&one_repeat_worker_request(job.clone(), "json")).unwrap();
    assert_eq!(receipt["pages"], 4);
    let file = std::fs::read(&output).unwrap();
    job["repeat"] = json!({"count": 2});
    job.as_object_mut().unwrap().remove("outputPath");
    let buffered = one_repeat_worker_request(job, "pdf");

    for bytes in [file, buffered] {
        let pdf = lopdf::Document::load_mem(&bytes).unwrap();
        let pages: Vec<_> = pdf.get_pages().into_values().collect();
        assert_eq!(pages.len(), 4);
        let mut link_ids = Vec::new();
        for pair in pages.chunks_exact(2) {
            let page = pdf.get_object(pair[0]).unwrap().as_dict().unwrap();
            let links = page.get(b"Annots").unwrap().as_array().unwrap();
            assert_eq!(links.len(), 1);
            let id = links[0].as_reference().unwrap();
            let link = pdf.get_object(id).unwrap().as_dict().unwrap();
            assert_eq!(link.get(b"P").unwrap().as_reference().unwrap(), pair[0]);
            let destination = link.get(b"Dest").unwrap().as_array().unwrap();
            assert_eq!(destination[0].as_reference().unwrap(), pair[1]);
            assert_eq!(destination[1].as_name().unwrap(), b"XYZ");
            link_ids.push(id);
        }
        assert_ne!(link_ids[0], link_ids[1]);
    }
}

#[test]
#[ignore = "opt-in pinned-engine native worker stress and toolbox qpdf proof"]
fn worker_repeat_large_file_exact_count() {
    let directory = repeat_test_directory();
    let output = directory.0.join("repeat.pdf");
    let started = std::time::Instant::now();
    let result = one_repeat_worker_request_with_timeout(two_page_file_repeat(&output, 200_000), "json", Duration::from_secs(600));
    let receipt: Value = serde_json::from_slice(&result).unwrap();
    assert_eq!(receipt["copies"], 200000);
    assert_eq!(receipt["pages"], 400000);
    assert_eq!(
        std::path::Path::new(receipt["path"].as_str().unwrap()),
        output.canonicalize().unwrap(),
    );
    assert_eq!(receipt["byteLength"], output.metadata().unwrap().len());
    let worker_ms = started.elapsed().as_millis();
    let mount = format!("{}:/scratch:ro", directory.0.display());
    for operation in ["--check", "--show-npages"] {
        let proof = Command::new("/usr/bin/docker").args([
            "run", "--rm", "--pull=never", "--network", "none", "-v", &mount,
            "-w", "/scratch", "yampdf-toolbox", "qpdf", operation, "repeat.pdf",
        ]).output().unwrap();
        assert!(proof.status.success(), "qpdf {operation}: {}", String::from_utf8_lossy(&proof.stderr));
        let stdout = String::from_utf8_lossy(&proof.stdout);
        eprintln!("qpdf {operation}: {}", stdout.trim());
        if operation == "--show-npages" {
            assert_eq!(stdout.trim(), "400000");
        }
    }
    eprintln!("worker_repeat_large_file copies=200000 pages=400000 file_bytes={} json_bytes={} elapsed_ms={worker_ms}",
        receipt["byteLength"], result.len());
}

fn assert_bounded_page_tree(document: &lopdf::Document, expected_widths: &[i64]) {
    fn walk(
        document: &lopdf::Document,
        id: lopdf::ObjectId,
        parent: Option<lopdf::ObjectId>,
        visited: &mut std::collections::HashSet<lopdf::ObjectId>,
        widths: &mut Vec<i64>,
    ) -> usize {
        assert!(visited.insert(id), "page tree cycle or duplicate reference {id:?}");
        let node = document.get_object(id).unwrap().as_dict().unwrap();
        assert_eq!(node.get(b"Parent").ok().map(|value| value.as_reference().unwrap()), parent);
        match node.get(b"Type").unwrap().as_name().unwrap() {
            b"Page" => {
                let box_values = node.get(b"MediaBox").unwrap().as_array().unwrap();
                widths.push(box_values[2].as_i64().unwrap());
                1
            }
            b"Pages" => {
                let kids = node.get(b"Kids").unwrap().as_array().unwrap();
                assert!(!kids.is_empty() && kids.len() <= 128);
                let count = kids.iter().map(|child| walk(document, child.as_reference().unwrap(), Some(id), visited, widths)).sum::<usize>();
                assert_eq!(node.get(b"Count").unwrap().as_i64().unwrap(), count as i64);
                count
            }
            other => panic!("unexpected page tree type {other:?}"),
        }
    }
    let root = document.catalog().unwrap().get(b"Pages").unwrap().as_reference().unwrap();
    let mut visited = std::collections::HashSet::new();
    let mut widths = Vec::new();
    assert_eq!(walk(document, root, None, &mut visited, &mut widths), expected_widths.len());
    assert_eq!(widths, expected_widths);
    assert_eq!(document.get_pages().len(), expected_widths.len());
    let tree_objects = document.objects.values().filter(|object| object.as_dict().is_ok_and(|dict| dict.has_type(b"Pages") || dict.has_type(b"Page"))).count();
    assert_eq!(visited.len(), tree_objects, "all output page tree nodes are reachable");
}

#[test]
fn file_merge_page_tree_boundaries_and_resource_limits_are_exact() {
    use std::sync::atomic::AtomicBool;
    use yampdf::pdf_service::{BulkMergeLimits, merge_files_to_path_with_receipt};
    let directory = repeat_test_directory();
    let first = directory.0.join("a.pdf");
    let second = directory.0.join("b.pdf");
    let output = directory.0.join("merged.pdf");
    std::fs::write(&first, minimal_pdf_with_width(400)).unwrap();
    std::fs::write(&second, minimal_pdf_with_width(612)).unwrap();
    let cancelled = AtomicBool::new(false);
    for count in [1, 128, 129, 16_384, 16_385] {
        let inputs = (0..count).map(|index| if index % 2 == 0 { &first } else { &second }).collect::<Vec<_>>();
        let widths = (0..count).map(|index| if index % 2 == 0 { 400 } else { 612 }).collect::<Vec<_>>();
        let limits = BulkMergeLimits::conservative(count, 1024, 1024 * count as u64, count * 2 + 8, count, 16 * 1024 * 1024, (count * 2 + 8) * 16, 1024 * 1024, 1024 * 1024);
        let receipt = merge_files_to_path_with_receipt(&inputs, &output, true, limits, &cancelled).unwrap();
        assert_eq!(receipt.pages, count);
        let bytes = std::fs::read(&output).unwrap();
        assert_eq!(receipt.byte_length, bytes.len() as u64);
        let document = lopdf::Document::load_mem(&bytes).unwrap();
        assert_bounded_page_tree(&document, &widths);
        if count == 129 {
            // Exactly one fewer object than the successful tree, including
            // its two leaf nodes, cannot fit even though a flat tree would.
            let needed = document.objects.len();
            for tight in [BulkMergeLimits { max_objects: needed - 1, ..limits }, BulkMergeLimits { max_xref_bytes: (needed - 1) * 16, ..limits }] {
                let error = merge_files_to_path_with_receipt(&inputs, &output, true, tight, &cancelled).unwrap_err();
                assert_eq!(error.code, "INVALID_INPUT");
                assert!(error.message.contains("object count"), "{}", error.message);
                assert_eq!(std::fs::read(&output).unwrap(), bytes);
                assert_eq!(std::fs::read_dir(&directory.0).unwrap().count(), 3);
            }
        }
    }
    // The source's tree order differs from object emission order and straddles
    // a leaf boundary. Parents must be assigned in page order before import.
    let mixed = directory.0.join("mixed.pdf");
    let mut source = lopdf::Document::load_mem(&minimal_pdf_with_width(400)).unwrap();
    let original_page = source.get_pages()[&1];
    let pages = source.catalog().unwrap().get(b"Pages").unwrap().as_reference().unwrap();
    let mut new_page = source.get_object(original_page).unwrap().as_dict().unwrap().clone();
    new_page.set("MediaBox", vec![0.into(), 0.into(), 612.into(), 792.into()]);
    let later_id = source.add_object(new_page);
    let node = source.get_object_mut(pages).unwrap().as_dict_mut().unwrap();
    node.set("Kids", vec![lopdf::Object::Reference(later_id), lopdf::Object::Reference(original_page)]);
    node.set("Count", 2);
    source.save(&mixed).unwrap();
    let mut inputs = vec![&first; 127];
    inputs.push(&mixed);
    let limits = BulkMergeLimits::conservative(128, 4096, 1024 * 1024, 1024, 129, 1024 * 1024, 1024 * 16, 1024 * 1024, 1024 * 1024);
    merge_files_to_path_with_receipt(&inputs, &output, true, limits, &cancelled).unwrap();
    let mut widths = vec![400; 127];
    widths.extend([612, 400]);
    assert_bounded_page_tree(&lopdf::Document::load(&output).unwrap(), &widths);
}

#[test]
fn file_merge_publishes_one_ordered_local_pdf_and_refuses_overwrite_by_default() {
    let root = std::env::temp_dir().join(format!("yampdf-file-worker-{}", std::process::id()));
    std::fs::create_dir(&root).expect("create file merge fixture directory");
    let first = root.join("a.pdf");
    let second = root.join("b.pdf");
    let output = root.join("merged.pdf");
    std::fs::write(&first, minimal_pdf_with_width(400)).unwrap();
    std::fs::write(&second, minimal_pdf_with_width(600)).unwrap();
    let job = json!({
        "contractVersion": 0,
        "operation": "mergeFiles",
        "filePaths": [&first, &second],
        "outputPath": &output,
    });
    let result: Value = serde_json::from_slice(&successful_payload(job.clone(), "json")).unwrap();
    assert_eq!(
        std::path::Path::new(result["path"].as_str().unwrap()),
        output.canonicalize().unwrap()
    );
    assert_eq!(result, json!({"path": output.canonicalize().unwrap()}));
    let mut opted = job.clone();
    opted["includeFileMergeReceipt"] = json!(true);
    opted["overwrite"] = json!(true);
    let receipt: Value = serde_json::from_slice(&successful_payload(opted.clone(), "json")).unwrap();
    let before = std::fs::read(&output).unwrap();
    assert_eq!(receipt, json!({
        "path": output.canonicalize().unwrap(), "pages": 2, "byteLength": before.len()
    }));
    opted["includeFileMergeReceipt"] = json!(false);
    let legacy: Value = serde_json::from_slice(&successful_payload(opted, "json")).unwrap();
    assert_eq!(legacy, result);
    let before = std::fs::read(&output).unwrap();
    assert_bounded_page_tree(&lopdf::Document::load_mem(&before).unwrap(), &[400, 600]);
    let inspected = successful_payload(
        json!({"contractVersion": 0, "operation": "inspect", "inputs": [&output]}),
        "json",
    );
    let report: Value = serde_json::from_slice(&inspected).unwrap();
    let boxes = report["boxesMm"].as_array().unwrap();
    assert_eq!(boxes.len(), 2);
    assert!(boxes[0]["w"].as_f64().unwrap() < boxes[1]["w"].as_f64().unwrap());
    let refused = handle(&job.to_string(), None);
    let diagnostic: Value = serde_json::from_slice(&refused[4..]).unwrap();
    assert_eq!(diagnostic["code"], "IO_ERROR");
    assert_eq!(diagnostic["operation"], "mergeFiles");
    assert_eq!(std::fs::read(&output).unwrap(), before);

    let mut invalid_late = job;
    invalid_late["overwrite"] = json!(true);
    invalid_late["includeFileMergeReceipt"] = json!(true);
    let invalid = root.join("invalid.pdf");
    std::fs::write(&invalid, b"%PDF-1.4\nbroken").unwrap();
    invalid_late["filePaths"] = json!([first, invalid]);
    assert_eq!(refusal(&invalid_late.to_string()).0, "PDF_INVALID");
    assert_eq!(std::fs::read(&output).unwrap(), before);
    assert_eq!(std::fs::read_dir(&root).unwrap().count(), 4);
    std::fs::remove_dir_all(&root).unwrap();
}

#[test]
fn file_merge_diagnoses_malformed_requests_before_io() {
    for (field, invalid) in [
        ("filePaths", json!([])),
        ("filePaths", json!(["x\0y"])),
        ("filePaths", json!(["x".repeat(4097)])),
        ("outputPath", json!(null)),
        ("deadlineMs", json!(600001)),
        ("overwrite", json!("yes")),
        ("includeFileMergeReceipt", json!(null)),
        ("includeFileMergeReceipt", json!("true")),
    ] {
        let mut job = json!({"contractVersion": 0, "operation": "mergeFiles", "filePaths": ["not-read.pdf"], "outputPath": "unused.pdf"});
        job[field] = invalid;
        let (code, diagnostic) = refusal(&job.to_string());
        assert_eq!(code, "INVALID_INPUT");
        assert!(diagnostic.contains(field), "{diagnostic}");
    }
    for value in [json!(false), json!(true)] {
        let job = json!({"contractVersion": 0, "operation": "merge", "inputs": ["not-read.pdf"], "includeFileMergeReceipt": value});
        let (code, diagnostic) = refusal(&job.to_string());
        assert_eq!(code, "INVALID_INPUT");
        assert!(diagnostic.contains("includeFileMergeReceipt"), "{diagnostic}");
    }
}

#[test]
fn arrange_pages_runs_offline_from_explicit_input_paths() {
    let root = std::env::temp_dir().join(format!("yampdf-arrange-worker-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(&root).unwrap();
    let _guard = WorkerTestDirectory(root.clone());
    let input = root.join("source.pdf");
    std::fs::write(&input, minimal_pdf()).unwrap();

    let output = successful_payload(json!({
        "contractVersion": 0,
        "operation": "arrangePages",
        "inputs": [input.to_string_lossy(), input.to_string_lossy()],
        "selections": [
            { "sourceIndex": 0, "from": 1, "to": 1 },
            { "sourceIndex": 1, "from": 1, "to": 1, "rotation": 90 }
        ]
    }), "pdf");
    let document = lopdf::Document::load_mem(&output).unwrap();
    let pages = document.get_pages();
    assert_eq!(pages.len(), 2);
    assert_ne!(pages[&1], pages[&2], "duplicate selection has independent page dictionaries");
    assert_eq!(document.get_object(pages[&1]).unwrap().as_dict().unwrap().get(b"Rotate").unwrap().as_i64().unwrap(), 0);
    assert_eq!(document.get_object(pages[&2]).unwrap().as_dict().unwrap().get(b"Rotate").unwrap().as_i64().unwrap(), 90);

    let (code, _) = refusal(&json!({
        "contractVersion": 0,
        "operation": "arrangePages",
        "inputs": [root.join("missing.pdf").to_string_lossy()],
        "selections": [{ "sourceIndex": 0, "from": 1 }]
    }).to_string());
    assert_eq!(code, "RESOURCE_MISSING");

    let (code, message) = refusal(&json!({
        "contractVersion": 0,
        "operation": "arrangePages",
        "inputs": [root.join("missing-index.pdf").to_string_lossy()],
        "selections": [{ "sourceIndex": 1, "from": 1 }]
    }).to_string());
    assert_eq!(code, "INVALID_INPUT");
    assert!(message.contains("sourceIndex"));

    let mut collation_job = json!({
        "contractVersion": 0,
        "operation": "arrangePages",
        "selectionOrder": "interleaved",
        "inputs": [input.to_string_lossy()],
        "selections": [
            { "sourceIndex": 0, "from": 1, "rotation": 90 },
            { "sourceIndex": 0, "from": 1, "rotation": 180 }
        ]
    });
    let collated = successful_payload(collation_job.clone(), "pdf");
    assert_eq!(lopdf::Document::load_mem(&collated).unwrap().get_pages().len(), 2);

    collation_job["selectionOrder"] = json!("unknown");
    let (code, message) = refusal(&collation_job.to_string());
    assert_eq!(code, "INVALID_INPUT");
    assert!(message.contains("selectionOrder"));

    collation_job["selectionOrder"] = json!("interleaved");
    collation_job["selections"][0]["parity"] = json!(false);
    let (code, message) = refusal(&collation_job.to_string());
    assert_eq!(code, "INVALID_INPUT");
    assert!(message.contains("selections[0].parity"));

    let oversized = root.join("oversized.pdf");
    std::fs::File::create(&oversized).unwrap().set_len(64 * 1024 * 1024 + 1).unwrap();
    let (code, message) = refusal(&json!({
        "contractVersion": 0,
        "operation": "arrangePages",
        "inputs": [oversized.to_string_lossy()],
        "selections": [{ "sourceIndex": 0, "from": 1 }]
    }).to_string());
    assert_eq!(code, "INVALID_INPUT");
    assert!(message.contains("file limit"));
}

#[test]
fn spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime() {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let test_dir = WorkerTestDirectory(std::env::temp_dir().join(format!(
        "yampdf-worker-offline-{}-{nonce}",
        std::process::id()
    )));
    let root = &test_dir.0;
    std::fs::create_dir_all(root.join("core")).expect("create isolated package home");
    let first = root.join("first.pdf");
    let second = root.join("second.pdf");
    let merged_path = root.join("merged.pdf");
    let composed_path = root.join("composed.pdf");
    std::fs::write(&first, minimal_pdf_with_width(400)).unwrap();
    std::fs::write(&second, minimal_pdf_with_width(600)).unwrap();

    let absent_engine = root.join("no-engine-installed");
    let mut command = Command::new(env!("CARGO_BIN_EXE_yampdf-worker"));
    command.env("YAMPDF_HOME", &root)
        .env("YAMPDF_ENGINE", &absent_engine)
        .env("YAMPDF_CHROME", &absent_engine)
        .env(
            "YAMPDF_TEST_REVOKE_ENGINE_PIN",
            yampdf::engine_manager_service::ENGINE_VERSION,
        );
    run_owned_worker_fixture(command, WORKER_FIXTURE_TIMEOUT, "PDF-only worker requests", move |mut stdin, mut stdout| {
        let merged = request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "contractVersion": 0,
                "operation": "merge",
                "inputs": [first.to_string_lossy(), second.to_string_lossy()],
            }),
            1,
            "pdf",
        )
        .remove(0);

        let saved = request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "operation": "save",
                "path": merged_path.to_string_lossy(),
                "bytesBase64": STANDARD.encode(&merged),
            }),
            1,
            "json",
        )
        .remove(0);
        let saved: Value = serde_json::from_slice(&saved).unwrap();
        assert_eq!(
            std::path::Path::new(saved["path"].as_str().unwrap()),
            merged_path.canonicalize().unwrap()
        );
        assert_eq!(std::fs::read(&merged_path).unwrap(), merged);
        let refusal = refuse_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "operation": "save",
                "path": merged_path.to_string_lossy(),
                "bytesBase64": STANDARD.encode(minimal_pdf()),
            }),
        );
        assert_eq!(refusal["code"], "IO_ERROR");
        assert_eq!(std::fs::read(&merged_path).unwrap(), merged, "default save refusal preserves existing bytes");

        let inspected = request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "contractVersion": 0,
                "operation": "inspect",
                "inputs": [merged_path.to_string_lossy()],
            }),
            1,
            "json",
        )
        .remove(0);
        let inspected: Value = serde_json::from_slice(&inspected).unwrap();
        assert_eq!(inspected["pages"], 2);
        assert!(inspected["boxesMm"][0]["w"].as_f64().unwrap() < inspected["boxesMm"][1]["w"].as_f64().unwrap());

        let split = request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "contractVersion": 0,
                "operation": "split",
                "inputs": [merged_path.to_string_lossy()],
                "ranges": ["1-1", "2-2"],
            }),
            2,
            "pdf",
        );
        assert_eq!(split.len(), 2);
        for (index, pdf) in split.iter().enumerate() {
            let report = request_worker(
                &mut stdin,
                &mut stdout,
                json!({
                    "contractVersion": 0,
                    "operation": "inspect",
                    "bytesBase64": STANDARD.encode(pdf),
                }),
                1,
                "json",
            )
            .remove(0);
            let report: Value = serde_json::from_slice(&report).unwrap();
            assert_eq!(report["pages"], 1);
            let expected_width = [141.111, 211.667][index];
            let actual_width = report["boxesMm"][0]["w"].as_f64().unwrap();
            assert!((actual_width - expected_width).abs() < 0.001);
        }

        let composed = request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "contractVersion": 0,
                "operation": "compose",
                "inputs": [first.to_string_lossy()],
                "sheet": "A4",
            }),
            1,
            "pdf",
        )
        .remove(0);
        let composed_info = request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "contractVersion": 0,
                "operation": "inspect",
                "bytesBase64": STANDARD.encode(&composed),
            }),
            1,
            "json",
        )
        .remove(0);
        let composed_info: Value = serde_json::from_slice(&composed_info).unwrap();
        assert_eq!(composed_info["pages"], 1);

        request_worker(
            &mut stdin,
            &mut stdout,
            json!({
                "operation": "save",
                "path": composed_path.to_string_lossy(),
                "bytesBase64": STANDARD.encode(&composed),
            }),
            1,
            "json",
        );
        assert_eq!(std::fs::read(&composed_path).unwrap(), composed);

        // Returning drops stdin and stdout; the fixture requires a clean child exit.
    }).unwrap_or_else(|failure| panic!("the worker exits cleanly after stdin closes: {failure}"));
    assert!(!absent_engine.exists(), "PDF-only operations never provision a browser");
}

#[cfg(target_os = "linux")]
#[test]
fn sync_worker_supervisor_times_out_its_owned_group() {
    check_supervisor_timeout(false);
    check_supervisor_timeout(true);
}

#[cfg(target_os = "linux")]
#[test]
fn stdio_supervisor_keeps_framed_output_separate_from_private_status() {
    use std::{fs, os::unix::fs::PermissionsExt};

    let dir = repeat_test_directory();
    let worker = dir.0.join("fixture");
    let supervisor = env!("CARGO_BIN_EXE_yampdf-worker");
    let probe = Command::new(supervisor)
        .args(["--sdk-supervisor-version", "--stdio"]).output().unwrap();
    assert!(probe.status.success());
    assert_eq!(probe.stdout, b"stdio-v1\n");
    let run = || Command::new(supervisor)
        .args(["--sdk-supervise-stdio-v1", "2000"]).arg(&worker)
        .stdin(Stdio::null()).output().unwrap();
    let missing = run();
    assert_eq!(serde_json::from_slice::<Value>(&missing.stderr).unwrap()["code"], "ENGINE_UNAVAILABLE");
    fs::write(&worker, r#"#!/bin/sh
echo '{"exit":0}' >&2
printf '\000\001\377'
exit 37
"#).unwrap();
    fs::set_permissions(&worker, fs::Permissions::from_mode(0o700)).unwrap();
    let result = run();
    assert!(result.status.success());
    assert_eq!(result.stdout, [0, 1, 255]);
    assert_eq!(serde_json::from_slice::<Value>(&result.stderr).unwrap(), json!({"exit": 37}));
}

#[cfg(target_os = "linux")]
fn check_supervisor_timeout(stdio: bool) {
    use std::{fs, os::unix::fs::PermissionsExt, path::PathBuf, time::{Duration, Instant}};

    let dir = repeat_test_directory();
    let worker = dir.0.join("fixture");
    let identities = dir.0.join("identities");
    let status_file = dir.0.join("status");
    fs::write(&worker, r#"#!/bin/sh
sleep 3 &
child=$!
cat "/proc/$$/stat" "/proc/$child/stat" > "$YAMPDF_TEST_WORKER_IDENTITIES"
wait "$child"
"#).unwrap();
    fs::set_permissions(&worker, fs::Permissions::from_mode(0o700)).unwrap();
    let mut control = WorkerChild::new(Command::new("sleep").arg("4").spawn().unwrap(), false);
    let started = Instant::now();
    let launch = if stdio {
        r#"exec timeout --kill-after=1s 4s "$@" 2>"$YAMPDF_TEST_WORKER_STATUS""#
    } else {
        r#"exec timeout --kill-after=1s 4s "$@" 3>"$YAMPDF_TEST_WORKER_STATUS""#
    };
    let status = Command::new("/bin/sh")
        .args(["-c", launch, "supervisor-fixture"])
        .arg(env!("CARGO_BIN_EXE_yampdf-worker"))
        .args([if stdio { "--sdk-supervise-stdio-v1" } else { "--sdk-supervise-v1" }, "500"])
        .arg(worker)
        .env("YAMPDF_TEST_WORKER_IDENTITIES", &identities)
        .env("YAMPDF_TEST_WORKER_STATUS", &status_file)
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null())
        .status().unwrap();
    assert!(status.success());
    assert!(started.elapsed() < Duration::from_secs(2));
    let reply: Value = serde_json::from_slice(&fs::read(status_file).unwrap()).unwrap();
    assert_eq!(reply["code"], "RENDER_TIMEOUT");
    let recorded = fs::read_to_string(identities).unwrap();
    let rows = recorded.lines().map(|line| {
        let (prefix, rest) = line.rsplit_once(") ").unwrap();
        let pid = prefix.split_whitespace().next().unwrap();
        let fields = rest.split_whitespace().collect::<Vec<_>>();
        (pid, fields[2], fields[19])
    }).collect::<Vec<_>>();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0].0, rows[0].1);
    assert_eq!(rows[0].1, rows[1].1);
    let deadline = Instant::now() + Duration::from_millis(200);
    loop {
        let unreaped = rows.iter().enumerate().any(|(index, (pid, _, started))| {
            fs::read_to_string(PathBuf::from(format!("/proc/{pid}/stat"))).ok()
                .and_then(|line| {
                    let fields = line.rsplit_once(") ")?.1.split_whitespace().collect::<Vec<_>>();
                    Some(fields[19] == *started && (index == 0 || fields[0] != "Z"))
                }).unwrap_or(false)
        });
        if !unreaped {
            break;
        }
        assert!(Instant::now() < deadline, "the native owner left its leader unreaped or a descendant running");
        std::thread::sleep(Duration::from_millis(5));
    }
    assert!(control.child_mut().try_wait().unwrap().is_none());
}
