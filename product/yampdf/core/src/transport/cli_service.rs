//! Shared commands for the standalone CLI and explicit worker CLI mode.
//! No-argument invocations retain the exact SDK framed protocol.
use std::ffi::OsString;
use std::io::{self, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use serde_json::{json, Value};
use crate::contract::errors_constant::{YamPdfError, CANCELLED, INVALID_INPUT, IO_ERROR, RESOURCE_MISSING};
use crate::contract::job_contract::{inline_pdf_limits, CONTRACT_VERSION};
use crate::engine::engine_manager_service::{ensure_pinned_engine_managed, provisioning_deadline};
use crate::io::save_service::{save, SaveOptions};
use crate::io::source_reader_service::read_source_bytes;
use super::{bulk_merge_request, worker_service};

const HELP_COMMANDS: &str = "\
  help, --help                         Show this help
  version, --version                   Show CLI, core and contract versions
  setup                                Provision or verify the pinned browser
  render --input HTML --output PDF [--overwrite]
                                       Render a resolved HTML file
  render --job JSON --output PDF [--overwrite]
                                       Render, batch or repeat a neutral job
  inspect --input PDF [--catalog]      Inspect a local PDF (JSON output)
  merge --input PDF --input PDF --output PDF [--overwrite]
  merge --job JSON --output PDF [--overwrite]
                                       Merge ordered PDF files with bounded native I/O

Job files use the neutral contract. For large repeat, explicitly set repeat.allowLargeOutput in the job.
The output path and overwrite permission come only from the command line.
Relative arguments resolve from the current directory. Direct HTML resources resolve from the HTML file.
";
static CANCEL: AtomicBool = AtomicBool::new(false);

#[cfg(unix)]
extern "C" fn cancel(_: libc::c_int) { CANCEL.store(true, Ordering::Relaxed); }

fn install_cancel_handler() -> Result<(), YamPdfError> {
    #[cfg(unix)] {
        // SAFETY: the handler only stores to a lock-free atomic flag, and this
        // one-shot explicit CLI mode exits without entering the SDK transport.
        for signal in [libc::SIGINT, libc::SIGTERM] {
            if unsafe { libc::signal(signal, cancel as *const () as libc::sighandler_t) } == libc::SIG_ERR {
                return Err(YamPdfError::new(IO_ERROR, "cli", "could not install cancellation handler"));
            }
        }
    }
    Ok(())
}

fn invalid(message: impl Into<String>) -> YamPdfError { YamPdfError::new(INVALID_INPUT, "cli", message) }
fn check_cancel(cancel: &AtomicBool) -> Result<(), YamPdfError> {
    if cancel.load(Ordering::Relaxed) { Err(YamPdfError::new(CANCELLED, "cli", "operation cancelled")) } else { Ok(()) }
}

#[derive(Default)]
struct Options {
    job: Option<String>,
    output: Option<String>,
    inputs: Vec<String>,
    overwrite: bool,
    catalog: bool,
}

fn path(value: &str) -> Result<String, YamPdfError> {
    if value.trim().is_empty() || value.contains('\0') || value.len() > bulk_merge_request::max_input_path_bytes() {
        return Err(invalid("paths must be nonempty local paths within the byte limit"));
    }
    Ok(value.to_string())
}

fn options(args: &[String]) -> Result<Options, YamPdfError> {
    let mut opts = Options::default();
    let mut args = args.iter();
    while let Some(flag) = args.next() {
        match flag.as_str() {
            "--overwrite" if !opts.overwrite => opts.overwrite = true,
            "--catalog" if !opts.catalog => opts.catalog = true,
            "--job" | "--output" | "--input" => {
                let value = path(args.next().filter(|value| !value.starts_with("--")).ok_or_else(|| invalid(format!("{flag} requires a path")))?)?;
                match flag.as_str() {
                    "--job" if opts.job.is_none() => opts.job = Some(value),
                    "--output" if opts.output.is_none() => opts.output = Some(value),
                    "--input" => opts.inputs.push(value),
                    _ => return Err(invalid(format!("duplicate option {flag}"))),
                }
            }
            _ => return Err(invalid(format!("unknown or duplicate option {flag}"))),
        }
    }
    Ok(opts)
}

fn load_job(path: &str, cancel: &AtomicBool) -> Result<Value, YamPdfError> {
    let bytes = read_source_bytes(Path::new(path), inline_pdf_limits().0.request_bytes, "cli", "job", RESOURCE_MISSING, Some(cancel))?;
    let job: Value = serde_json::from_slice(&bytes).map_err(|_| invalid("job file must contain valid JSON"))?;
    if !job.is_object() || job.get("outputPath").is_some() || job.get("overwrite").is_some() || job.get("includeImageEvidence").is_some() {
        return Err(invalid("job must be an object; outputPath, overwrite and image evidence are not CLI job options"));
    }
    Ok(job)
}

/// The worker owns contract validation and dispatch. Borrow the PDF payload
/// directly from its single response frame for atomic save, without decoding
/// base64 or duplicating the planner/PDF algorithms.
fn execute_job(job: &Value, output: Option<&str>, overwrite: bool, cancel: &AtomicBool) -> Result<Value, Value> {
    check_cancel(cancel).map_err(diagnostic)?;
    let frame = worker_service::handle_with_repeat_cancellation(&job.to_string(), None, cancel);
    let malformed = || diagnostic(YamPdfError::new(IO_ERROR, "cli", "invalid native response frame"));
    let prefix = frame.get(..4).ok_or_else(malformed)?;
    let header_len = u32::from_be_bytes(prefix.try_into().map_err(|_| malformed())?) as usize;
    let header_end = 4usize.checked_add(header_len).ok_or_else(malformed)?;
    let header: Value = serde_json::from_slice(frame.get(4..header_end).ok_or_else(malformed)?).map_err(|_| malformed())?;
    let payload = frame.get(header_end..).ok_or_else(malformed)?;
    if header["ok"] == false && payload.is_empty() { return Err(header); }
    if header["ok"] != true || header["payloadLength"].as_u64() != Some(payload.len() as u64) { return Err(malformed()); }
    match header["kind"].as_str() {
        Some("pdf") => {
            let path = output.ok_or_else(malformed)?;
            check_cancel(cancel).map_err(diagnostic)?;
            let saved = save(payload, path, &SaveOptions { overwrite }).map_err(diagnostic)?;
            Ok(json!({"path": saved.to_string_lossy(), "byteLength": payload.len()}))
        }
        Some("json") => serde_json::from_slice(payload).map_err(|_| malformed()),
        _ => Err(malformed()),
    }
}

fn diagnostic(error: YamPdfError) -> Value {
    json!({"ok":false,"code":error.code,"operation":error.operation,"message":error.message})
}

fn dispatch(command: &str, opts: Options, cancel: &AtomicBool) -> Result<Value, Value> {
    let job = match command {
        "render" if !opts.catalog && opts.output.is_some() => {
            let mut job = match (opts.job.as_deref(), opts.inputs.as_slice()) {
                (Some(job_path), []) => load_job(job_path, cancel).map_err(diagnostic)?,
                (None, [html_path]) => json!({
                    "contractVersion": CONTRACT_VERSION,
                    "operation": "render",
                    "htmlFile": html_path,
                }),
                _ => return Err(diagnostic(invalid("render requires one --input or --job"))),
            };
            if !matches!(job["operation"].as_str(), Some("render" | "renderBatch" | "repeat")) {
                return Err(diagnostic(invalid("render requires a render, renderBatch or repeat job")));
            }
            if job["operation"] == "repeat" && job["repeat"]["allowLargeOutput"] == true {
                job["outputPath"] = json!(opts.output);
                job["overwrite"] = json!(opts.overwrite);
            }
            job
        }
        "inspect" if opts.job.is_none() && opts.output.is_none() && !opts.overwrite && opts.inputs.len() == 1 => {
            let bytes = read_source_bytes(Path::new(&opts.inputs[0]), bulk_merge_request::native_limits(1).max_input_file_bytes as usize, "inspect", "PDF input", RESOURCE_MISSING, Some(cancel)).map_err(diagnostic)?;
            check_cancel(cancel).map_err(diagnostic)?;
            let (info, catalog) = if opts.catalog {
                let result = crate::pdf::pdf_service::inspect_catalog(&bytes, "inspect").map_err(diagnostic)?;
                (result.inspection, Some(result.catalog))
            } else { (crate::pdf::pdf_service::inspect(&bytes, "inspect").map_err(diagnostic)?, None) };
            check_cancel(cancel).map_err(diagnostic)?;
            return Ok(worker_service::inspection_json(info, catalog));
        }
        "merge" if opts.output.is_some() && !opts.catalog && (opts.job.is_some() != !opts.inputs.is_empty()) => {
            let mut job = if let Some(job_path) = opts.job.as_deref() { load_job(job_path, cancel).map_err(diagnostic)? }
                else { json!({"contractVersion": CONTRACT_VERSION, "operation":"mergeFiles", "filePaths":opts.inputs}) };
            if job["operation"] != "mergeFiles" { return Err(diagnostic(invalid("merge requires a mergeFiles job"))); }
            job["outputPath"] = json!(opts.output);
            job["overwrite"] = json!(opts.overwrite);
            job["includeFileMergeReceipt"] = json!(true);
            job
        }
        _ => return Err(diagnostic(invalid("invalid command arguments; see help"))),
    };
    execute_job(&job, opts.output.as_deref(), opts.overwrite, cancel)
}

fn run(args: &[String], invocation: &str, cancel: &AtomicBool) -> Result<String, Value> {
    let command = args.first().map(String::as_str).unwrap_or("help");
    if args.len() <= 1 {
        match command {
            "help" | "--help" => return Ok(format!("YamPdf native CLI\n\nUsage: {invocation} <command> [options]\n\n{HELP_COMMANDS}")),
            "version" | "--version" => {
                let version = env!("CARGO_PKG_VERSION");
                return Ok(json!({
                    "applications": { "native-cli": version },
                    "coreVersion": version,
                    "contractVersion": CONTRACT_VERSION
                }).to_string());
            }
            "setup" => {
                check_cancel(cancel).map_err(diagnostic)?;
                let path = ensure_pinned_engine_managed("managed", provisioning_deadline(), cancel).map_err(diagnostic)?;
                return Ok(json!({"ok":true,"path":path.to_string_lossy()}).to_string());
            }
            _ => {}
        }
    }
    let value = dispatch(command, options(&args[1..]).map_err(diagnostic)?, cancel)?;
    Ok(value.to_string())
}

/// Return None for every existing SDK and supervisor invocation. The private
/// prefix prevents command parsing from changing ordinary framed requests.
pub fn run_if_requested() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()? != "--cli" { return None; }
    Some(i32::from(run_process(args, "yampdf-worker --cli")))
}

/// Run the standalone command without a worker transport prefix.
pub fn run_cli() -> u8 {
    run_process(std::env::args_os().skip(1), "yampdf")
}

fn run_process(args: impl Iterator<Item = OsString>, invocation: &str) -> u8 {
    let result = args.map(|arg| arg.into_string().map_err(|_| diagnostic(invalid("CLI arguments must be valid UTF-8")))).collect::<Result<Vec<_>, _>>()
        .and_then(|args| {
            if !matches!(args.first().map(String::as_str), None | Some("help" | "--help" | "version" | "--version")) {
                install_cancel_handler().map_err(diagnostic)?;
            }
            run(&args, invocation, &CANCEL)
        });
    match result {
        Ok(output) => if writeln!(io::stdout().lock(), "{output}").is_ok() { 0 } else { 1 },
        Err(error) => {
            let _ = writeln!(io::stderr().lock(), "{error}");
            match error["code"].as_str() { Some(INVALID_INPUT) => 2, Some(CANCELLED) => 130, _ => 1 }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn precancelled_execution_never_provisions_or_dispatches() {
        let error = run(&["setup".into()], "yampdf", &AtomicBool::new(true)).unwrap_err();
        assert_eq!(error["code"], CANCELLED);
        let error = execute_job(&json!({"operation":"render"}), Some("never-created.pdf"), false, &AtomicBool::new(true)).unwrap_err();
        assert_eq!(error["code"], CANCELLED);
    }
}
