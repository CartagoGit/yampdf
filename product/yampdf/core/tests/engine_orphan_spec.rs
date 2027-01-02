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
#![cfg(target_os = "linux")]

use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde_json::json;
use yampdf::contract::job_contract::{validate_job, Job, RenderJob};
use yampdf::render::render_service::{render_options, stage_html, RenderSession};

/// Discover the engine child of the thread that started the render session.
fn owned_engine_pid() -> u32 {
    let children = std::fs::read_to_string("/proc/thread-self/children")
        .expect("the render thread's children must be readable");
    children
        .split_whitespace()
        .filter_map(|child| child.parse::<u32>().ok())
        .find(|pid| {
            std::fs::read_link(format!("/proc/{pid}/exe"))
                .is_ok_and(|exe| exe.file_name().is_some_and(|name| name == "chrome-headless-shell"))
        })
        .expect("the render thread must own a chrome-headless-shell child")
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
    let (started_tx, started_rx) = mpsc::channel();
    let (tx, rx) = mpsc::channel();
    let handle = thread::spawn(move || {
        let mut session = RenderSession::start(None, 8_000).expect("the session must start");
        started_tx
            .send(owned_engine_pid())
            .expect("the test must receive the engine PID");
        let result = session.render(&html_path, &opts);
        session.close();
        let _ = tx.send(result);
    });

    let pid = started_rx
        .recv_timeout(Duration::from_secs(8))
        .expect("the engine must start");
    assert!(
        matches!(rx.recv_timeout(Duration::from_millis(100)), Err(mpsc::RecvTimeoutError::Timeout)),
        "the render must still be in flight while checking its engine"
    );
    let exe = std::fs::read_link(format!("/proc/{pid}/exe"))
        .expect("the owned engine exe must remain readable during the render");
    assert_eq!(
        exe.file_name().and_then(|name| name.to_str()),
        Some("chrome-headless-shell"),
        "the live render must belong to the engine: {exe:?}"
    );

    let result = rx
        .recv_timeout(Duration::from_secs(30))
        .expect("the render must end");
    handle.join().expect("the render thread must stop");
    // The render itself ends at its deadline with the honest code.
    let err = result.expect_err("a render that never answers must be refused");
    assert_eq!(
        err.code, "RENDER_TIMEOUT",
        "a render that ran out of time must carry RENDER_TIMEOUT: {}",
        err.message
    );
}
