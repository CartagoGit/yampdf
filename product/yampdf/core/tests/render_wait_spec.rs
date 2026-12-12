//! The render waits for its DEADLINE, and the deadline answers.
//!
//! The engine's connection carries a read timeout of its own. When it
//! expires the socket says it had nothing to read — the operating system
//! calls that EAGAIN — and the render used to end there, with the code of
//! a broken connection. The truth is that the render took too long, and
//! the code that says so is RENDER_TIMEOUT.
//!
//! The wait goes on until the render's deadline decides that the wait is
//! over. This spec drives the REAL engine against a resource that never
//! answers, so the deadline is the only thing that can end the render.
//!
//! cargo test --release --test render_wait_spec -- --test-threads=1
use std::net::TcpListener;
use std::thread;
use std::time::Duration;

use serde_json::json;
use yampdf::contract::job_contract::{validate_job, Job, RenderJob};
use yampdf::render::render_service::{render_options, stage_html, RenderSession};

/// The render job the contract builds, from the job a caller would send.
fn a_render_job(html: String) -> RenderJob {
    let job = validate_job(&json!({
        "contractVersion": 0,
        "operation": "render",
        "html": html,
        "size": ["100mm", "50mm"],
        "waitForNetwork": true,
        // This spec exercises the WAIT for the network, so the network must
        // be reachable: with the network blocked the requests never leave
        // and the page reaches networkIdle immediately — which would prove
        // nothing about the deadline. The opt-in is the point: a job that
        // wants the network asks for it.
        "network": true,
    }))
    .expect("the job must be valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    job
}

/// A document whose resources NEVER answer.
///
/// The render waits for the network to be idle, and a document with more
/// than a couple of pending requests never reaches that: the deadline is
/// the only thing that can end the render.
fn a_document_that_never_finishes(port: u16) -> String {
    let images: String = (0..20)
        .map(|i| format!("<img src='http://127.0.0.1:{port}/never-{i}.png'>"))
        .collect();
    format!("<style>@page{{size:100mm 50mm;margin:0}}</style>{images}")
}

/// A listener that accepts connections and NEVER answers them.
///
/// The render waits for the document's load event, and a document with a
/// pending resource never reaches it: the deadline is the only thing that
/// can end the render.
fn a_server_that_never_answers() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("the listener must bind");
    let port = listener.local_addr().expect("the listener must have an address").port();
    thread::spawn(move || {
        // The connections are held open and never answered. The socket is
        // closed when the test process ends.
        let mut held = Vec::new();
        for stream in listener.incoming() {
            match stream {
                Ok(stream) => held.push(stream),
                Err(_) => break,
            }
        }
    });
    port
}

#[test]
fn a_render_that_never_answers_ends_at_the_deadline() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned, the deadline is not exercised");
        return;
    }
    let port = a_server_that_never_answers();
    let job = a_render_job(a_document_that_never_finishes(port));
    let staging = yampdf::render::render_service::staging_dir().expect("the staging dir");
    let html_path = stage_html(&job, &staging).expect("the document must stage");
    let opts = render_options(&job).expect("the options must resolve");
    // A one-second deadline: the engine cannot answer in time, and the
    // deadline is what must end the render.
    let mut session = RenderSession::start(None, 1000).expect("the session must start");
    let started = std::time::Instant::now();
    let err = session
        .render(&html_path, &opts)
        .expect_err("a render that never answers must be refused");
    let elapsed = started.elapsed();
    session.close();
    assert_eq!(
        err.code, "RENDER_TIMEOUT",
        "a render that ran out of time must carry RENDER_TIMEOUT, not the code of a broken pipe: {}",
        err.message
    );
    assert!(
        elapsed < Duration::from_secs(30),
        "the render must end at its deadline, not be waited on: {elapsed:?}"
    );
}

#[test]
fn a_render_that_answers_in_time_is_unaffected() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned, the render is not exercised");
        return;
    }
    let job = a_render_job(
        "<style>@page{size:100mm 50mm;margin:0}</style><p>quick</p>".to_string(),
    );
    let staging = yampdf::render::render_service::staging_dir().expect("the staging dir");
    let html_path = stage_html(&job, &staging).expect("the document must stage");
    let opts = render_options(&job).expect("the options must resolve");
    let mut session = RenderSession::start(None, 30_000).expect("the session must start");
    let pdf = session
        .render(&html_path, &opts)
        .expect("a render that answers in time must succeed");
    session.close();
    assert!(
        pdf.starts_with(b"%PDF-"),
        "the render must produce a PDF: {}",
        String::from_utf8_lossy(&pdf.get(0..8).unwrap_or(b""))
    );
}
