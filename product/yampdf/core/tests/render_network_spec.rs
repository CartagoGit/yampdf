//! A render does not reach the network unless the job says so.
//!
//! The threat model (docs/planning/05-runtime-security.md) says it in the
//! contract's own words: "By default: document JS and network disabled
//! unless authorized", and "Even trusted content can reference unexpected
//! URLs." The JavaScript half of that promise was implemented; the NETWORK
//! half was not, and a document that named an external URL made the
//! machine contact it.
//!
//! These specs drive the REAL engine against a REAL local listener and
//! count the connections: a document that names the listener must leave it
//! alone unless the job authorizes the network.
//!
//! cargo test --release --test render_network_spec -- --test-threads=1
use std::net::TcpListener;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use serde_json::json;
use yampdf::contract::job_contract::{validate_job, Job, RenderJob, StyleSpec};
use yampdf::io::process_guard::TempDir;
use yampdf::render::render_service::{render_options, stage_html, RenderSession};

/// A listener that COUNTS the connections it receives.
///
/// It accepts them and answers nothing: the proof is about whether the
/// engine REACHES the address at all, not about what comes back.
fn a_server_that_counts() -> (u16, Arc<AtomicUsize>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("the listener must bind");
    let port = listener.local_addr().expect("the address").port();
    let hits = Arc::new(AtomicUsize::new(0));
    let counter = Arc::clone(&hits);
    thread::spawn(move || {
        for stream in listener.incoming() {
            if stream.is_ok() {
                counter.fetch_add(1, Ordering::SeqCst);
            }
        }
    });
    (port, hits)
}

/// The render job the contract builds, from the job a caller would send.
fn a_render_job(html: String, network: bool) -> RenderJob {
    let job = validate_job(&json!({
        "contractVersion": 0,
        "operation": "render",
        "html": html,
        "size": ["100mm", "50mm"],
        "network": network,
    }))
    .expect("the job must be valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    job
}

/// A document that NAMES the listener.
fn a_document_naming(port: u16) -> String {
    format!(
        "<style>@page{{size:100mm 50mm;margin:0}}</style><p>hello</p><img src='http://127.0.0.1:{port}/beacon.png'>"
    )
}

/// Render the document and report the PDF length and the connections seen.
fn render_and_count(network: bool) -> (usize, usize) {
    let (port, hits) = a_server_that_counts();
    let job = a_render_job(a_document_naming(port), network);
    let staging = yampdf::render::render_service::staging_dir().expect("the staging dir");
    let html_path = stage_html(&job, &staging).expect("the document must stage");
    let opts = render_options(&job).expect("the options must resolve");
    let mut session = RenderSession::start(None, 30_000).expect("the session must start");
    let pdf = session
        .render(&html_path, &opts)
        .expect("the render must succeed");
    session.close();
    // Give a request that was already in flight the moment to land.
    thread::sleep(Duration::from_millis(800));
    (pdf.len(), hits.load(Ordering::SeqCst))
}

#[test]
fn a_render_does_not_reach_the_network_by_default() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned, the render is not exercised");
        return;
    }
    let (bytes, hits) = render_and_count(false);
    assert!(
        bytes > 0,
        "the render must still produce a document with the network disabled"
    );
    assert_eq!(
        hits, 0,
        "a document that names an address must not make the machine contact it: {hits} connections were made"
    );
}

#[test]
fn a_job_that_authorizes_the_network_reaches_it() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned, the render is not exercised");
        return;
    }
    let (_bytes, hits) = render_and_count(true);
    assert!(
        hits > 0,
        "a job that authorizes the network must really reach it: the option would be a lie"
    );
}

#[test]
fn a_staged_stylesheet_cannot_reach_the_network_without_opt_in() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no approved engine provisioned");
        return;
    }

    let (port, hits) = a_server_that_counts();
    let source = TempDir::create(&std::env::temp_dir(), "yampdf-css-network-source-").unwrap();
    let staging = TempDir::create(&std::env::temp_dir(), "yampdf-css-network-stage-").unwrap();
    let css = source.path().join("sheet.css");
    std::fs::write(&css, format!("@import 'http://127.0.0.1:{port}/probe.css';")).unwrap();
    let mut job = a_render_job("<p>Stylesheet network policy</p>".into(), false);
    job.styles.push(StyleSpec {
        kind: "css".into(),
        content: None,
        file: Some(css.to_str().unwrap().into()),
    });
    let path = stage_html(&job, &staging.path().to_path_buf()).unwrap();

    let mut session = RenderSession::start(None, 30_000).unwrap();
    session.render(&path, &render_options(&job).unwrap()).unwrap();
    assert_eq!(hits.load(Ordering::SeqCst), 0);

    job.network = true;
    session.render(&path, &render_options(&job).unwrap()).unwrap();
    session.close();
    assert!(hits.load(Ordering::SeqCst) > 0, "the allow control must reach the listener");
}

#[test]
fn a_reused_render_session_resets_network_policy_for_every_document() {
    if yampdf::engine_service::resolve_engine().is_none() {
        eprintln!("SKIP: no engine provisioned, the render is not exercised");
        return;
    }
    let (port, hits) = a_server_that_counts();
    let staging = yampdf::render::render_service::staging_dir().expect("the staging dir");
    let blocked_job = a_render_job(a_document_naming(port), false);
    let html_path = stage_html(&blocked_job, &staging).expect("the document must stage");
    let mut session = RenderSession::start(None, 30_000).expect("the session must start");
    let mut counts = Vec::new();
    for network in [false, true, false] {
        let job = a_render_job(a_document_naming(port), network);
        let opts = render_options(&job).expect("the options must resolve");
        session
            .render(&html_path, &opts)
            .expect("every policy transition must still render a PDF");
        thread::sleep(Duration::from_millis(800));
        counts.push(hits.load(Ordering::SeqCst));
    }
    session.close();
    assert_eq!(counts[0], 0, "false must block the first document");
    assert!(
        counts[1] > counts[0],
        "true must clear the previous blocked URL policy: {counts:?}"
    );
    assert_eq!(
        counts[2], counts[1],
        "false must reapply blocking after the authorized document: {counts:?}"
    );
}

#[test]
fn the_network_option_defaults_to_off() {
    // A job that says nothing about the network must not reach it: the
    // default is the promise, not a convention.
    let job = validate_job(&json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": ["100mm", "50mm"],
    }))
    .expect("the job must be valid");
    let Job::Render(job) = job else { panic!("expected a render job") };
    assert!(
        !job.network,
        "the network is off unless the job asks for it"
    );
    let opts = render_options(&job).expect("the options must resolve");
    assert!(
        !opts.network,
        "the options must carry the default: the network is off"
    );
}

#[test]
fn a_network_that_is_not_a_boolean_is_refused() {
    let err = validate_job(&json!({
        "contractVersion": 0,
        "operation": "render",
        "html": "<p>x</p>",
        "size": ["100mm", "50mm"],
        "network": "yes please",
    }))
    .expect_err("a field of the wrong type must be refused");
    assert!(
        err.message.contains("network"),
        "the refusal must name the field: {}",
        err.message
    );
}
