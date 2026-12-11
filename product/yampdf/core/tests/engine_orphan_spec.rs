//! The orphan check finds the REAL engine, while it is rendering.
//!
//! The bindings' suites prove that the check finds a leftover whose
//! executable is named like the engine. This proves the thing that
//! matters most: the check finds the ENGINE ITSELF, the process the core
//! really runs, while a render is in flight — and it finds it by reading
//! the executable, never a command line that merely mentions it.
//!
//! The render is one whose resources never answer, so the engine stays
//! alive for the whole deadline: the check has a real engine to find.
//!
//! cargo test --release --test engine_orphan_spec -- --test-threads=1
use std::path::PathBuf;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde_json::json;
use yampdf::contract::job_contract::{validate_job, Job, RenderJob};
use yampdf::render::render_service::{render_options, stage_html, RenderSession};

/// The PIDs whose EXECUTABLE is the engine.
///
/// This is the same question the bindings ask, asked in Rust: the target
/// of /proc/<pid>/exe, never the command line.
fn pids_of_the_engine() -> Vec<u32> {
    let mut found = Vec::new();
    let Ok(entries) = std::fs::read_dir("/proc") else { return found };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        if !name.chars().all(|c| c.is_ascii_digit()) { continue; }
        let exe = PathBuf::from("/proc").join(name).join("exe");
        let Ok(target) = std::fs::read_link(&exe) else { continue };
        let target = target.to_string_lossy();
        if target.contains("chrome-headless-shell") {
            if let Ok(pid) = name.parse::<u32>() {
                found.push(pid);
            }
        }
    }
    found
}

/// The state of a process: a zombie is a process that is already dead.
fn state_of(pid: u32) -> String {
    let Ok(stat) = std::fs::read_to_string(format!("/proc/{pid}/stat")) else {
        return "gone".to_string();
    };
    let Some(at) = stat.rfind(')') else { return "gone".to_string() };
    stat[at + 2..].split_whitespace().next().unwrap_or("?").to_string()
}

#[test]
fn the_engine_is_found_while_it_renders() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned, there is no engine to find");
        return;
    }
    // A document whose resources never answer: the engine stays alive for
    // the whole deadline, so the check has a real engine to find.
    let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("the listener must bind");
    let port = listener.local_addr().expect("the address").port();
    thread::spawn(move || {
        let mut held = Vec::new();
        for stream in listener.incoming() {
            match stream {
                Ok(stream) => held.push(stream),
                Err(_) => break,
            }
        }
    });
    let images: String = (0..20)
        .map(|i| format!("<img src='http://127.0.0.1:{port}/never-{i}.png'>"))
        .collect();
    let html = format!("<style>@page{{size:100mm 50mm;margin:0}}</style>{images}");
    let job = validate_job(&json!({
        "contractVersion": 0,
        "operation": "render",
        "html": html,
        "size": ["100mm", "50mm"],
        "waitForNetwork": true,
        // This spec needs the render to HANG on the network, so the network
        // must be reachable: with it blocked the requests never leave and
        // the render finishes at once — there would be no engine running to
        // find. The opt-in is the point: a job that wants the network asks
        // for it.
        "network": true,
    }))
    .expect("the job must be valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    let job: RenderJob = job;

    let staging = yampdf::render::render_service::staging_dir().expect("the staging dir");
    let html_path = stage_html(&job, &staging).expect("the document must stage");
    let opts = render_options(&job).expect("the options must resolve");

    // The render runs in its own thread: the check needs the engine to be
    // ALIVE, and the engine is alive while the render waits.
    let (tx, rx) = mpsc::channel();
    let path = html_path.clone();
    let opts_send = opts;
    let handle = thread::spawn(move || {
        let mut session = RenderSession::start(None, 8_000).expect("the session must start");
        let result = session.render(&path, &opts_send);
        session.close();
        let _ = tx.send(result);
    });

    // Give the engine a moment to start, then look for it.
    let mut found: Vec<u32> = Vec::new();
    let deadline = std::time::Instant::now() + Duration::from_secs(6);
    while std::time::Instant::now() < deadline {
        found = pids_of_the_engine();
        if !found.is_empty() { break; }
        thread::sleep(Duration::from_millis(50));
    }
    assert!(
        !found.is_empty(),
        "the check must find the engine while it renders: nothing answered"
    );
    for pid in &found {
        let state = state_of(*pid);
        assert_ne!(
            state, "Z",
            "the engine must be ALIVE: pid {pid} is a zombie (a dead process waiting to be reaped)"
        );
        assert_ne!(state, "gone", "the engine must be alive: pid {pid} is gone");
    }
    // The engine's executable is the engine: the check reads the target of
    // /proc/<pid>/exe, and that is what it found.
    for pid in &found {
        let exe = std::fs::read_link(format!("/proc/{pid}/exe")).expect("the exe must be readable");
        assert!(
            exe.to_string_lossy().contains("chrome-headless-shell"),
            "the found process must BE the engine: {exe:?}"
        );
    }

    let result = rx.recv_timeout(Duration::from_secs(30)).expect("the render must end");
    handle.join().ok();
    // The render itself ends at its deadline with the honest code.
    let err = result.expect_err("a render that never answers must be refused");
    assert_eq!(
        err.code, "RENDER_TIMEOUT",
        "a render that ran out of time must carry RENDER_TIMEOUT: {}",
        err.message
    );
}
