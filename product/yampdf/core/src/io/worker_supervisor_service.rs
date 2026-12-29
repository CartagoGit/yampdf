//! One-shot Linux owner for synchronous SDK calls. The supervisor alone
//! writes status to fd 3 (Node) or to a reserved stderr (three-stream hosts).
//! Worker frames always pass through stdout unchanged.

use super::process_guard::ProcessGuard;
use serde_json::{json, Value};
use std::ffi::OsStr;
use std::fs::File;
use std::io;
use std::os::fd::FromRawFd;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

const STATUS_FD: libc::c_int = 3;
static CANCELLED: AtomicBool = AtomicBool::new(false);

extern "C" fn cancel(_: libc::c_int) {
    CANCELLED.store(true, Ordering::Relaxed);
}

pub fn run_if_requested() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    let flag = args.next()?;
    if flag == "--sdk-supervisor-version" {
        // Older workers ignore extra probe arguments and only return "1".
        if args.next().as_deref() == Some(OsStr::new("--stdio")) {
            println!("stdio-v1");
        } else {
            println!("1");
        }
        return Some(0);
    }
    let reserve_stderr = flag == "--sdk-supervise-stdio-v1";
    if !reserve_stderr && flag != "--sdk-supervise-v1" {
        return None;
    }
    let timeout = args.next().and_then(|value| value.to_str()?.parse::<u32>().ok());
    let worker = args.next();
    let (Some(timeout @ 1..), Some(worker), None) = (timeout, worker, args.next()) else {
        return Some(2);
    };
    let status: Box<dyn io::Write> = if reserve_stderr {
        Box::new(io::stderr().lock())
    } else {
        // SAFETY: this mode owns descriptor 3. Check that it is open and prevent
        // the worker and its descendants from inheriting the diagnostic channel.
        unsafe {
            if libc::fcntl(STATUS_FD, libc::F_SETFD, libc::FD_CLOEXEC) == -1 {
                return Some(2);
            }
            Box::new(File::from_raw_fd(STATUS_FD))
        }
    };
    // SAFETY: the handler only sets an atomic. The process exits after this
    // invocation and never runs the regular worker entry point.
    if unsafe { libc::signal(libc::SIGTERM, cancel as *const () as libc::sighandler_t) }
        == libc::SIG_ERR
    {
        return Some(2);
    }
    // Never let an untrusted diagnostic become a supervisor result.
    let diagnostics = if reserve_stderr { Stdio::null() } else { Stdio::inherit() };
    let result = supervise(&worker, Duration::from_millis(u64::from(timeout)), diagnostics);
    Some(if serde_json::to_writer(status, &result).is_ok() { 0 } else { 2 })
}

fn supervise(worker: &OsStr, timeout: Duration, diagnostics: Stdio) -> Value {
    let deadline = Instant::now() + timeout;
    let mut command = Command::new(worker);
    command.stdin(Stdio::inherit()).stdout(Stdio::inherit()).stderr(diagnostics);
    let mut child = match ProcessGuard::start_command(command) {
        Ok(child) => child,
        Err(error) => return error_status("ENGINE_UNAVAILABLE", error),
    };
    loop {
        if CANCELLED.load(Ordering::Relaxed) || Instant::now() >= deadline {
            child.kill_group();
            return json!({
                "code": "RENDER_TIMEOUT",
                "message": format!("worker exceeded {}ms", timeout.as_millis()),
            });
        }
        match child.try_finish() {
            Ok(Some(status)) => return json!({ "exit": status.code() }),
            Ok(None) => std::thread::sleep(Duration::from_millis(2)),
            Err(error) => return error_status("IO_ERROR", error),
        }
    }
}

fn error_status(code: &str, error: io::Error) -> Value {
    json!({ "code": code, "message": error.to_string() })
}
