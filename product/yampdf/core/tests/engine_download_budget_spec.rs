//! Managed provisioning checks with localhost-only synthetic archive responses.

use serde_json::Value;
use std::io::{self, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};
use yampdf::engine_manager_service::{ENGINE_MAX_BYTES, ENGINE_TARGET_SUPPORTED};
use yampdf::io::process_guard::TempDir;

const REQUEST_BUDGET_MS: u64 = 550;
const WATCHDOG: Duration = Duration::from_secs(8);

fn temp_home() -> TempDir {
    let directory = TempDir::create(&std::env::temp_dir(), "yampdf-download-budget").unwrap();
    // The engine recognises extracted packages by the core directory.
    std::fs::create_dir(directory.path().join("core")).unwrap();
    directory
}

fn listener() -> TcpListener {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    listener
}

fn request_url(listener: &TcpListener) -> String {
    format!("http://{}/engine.zip", listener.local_addr().unwrap())
}

fn provision(home: &Path, url: &str, policy: &str) -> (Value, Duration) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_yampdf-engine"))
        .args(["ensure", policy])
        .env("YAMPDF_HOME", home)
        .env("YAMPDF_ENGINE_URL", url)
        .env("YAMPDF_ENGINE_DOWNLOAD_TIMEOUT_MS", REQUEST_BUDGET_MS.to_string())
        .env_remove("YAMPDF_ENGINE_SHA256")
        .env_remove("YAMPDF_TEST_REVOKE_ENGINE_PIN")
        .env_remove("HTTP_PROXY")
        .env_remove("HTTPS_PROXY")
        .env_remove("ALL_PROXY")
        .env_remove("http_proxy")
        .env_remove("https_proxy")
        .env_remove("all_proxy")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let started = Instant::now();
    loop {
        if child.try_wait().unwrap().is_some() {
            break;
        }
        if started.elapsed() >= WATCHDOG {
            child.kill().unwrap();
            child.wait().unwrap();
            panic!("engine provisioning exceeded its test watchdog");
        }
        thread::sleep(Duration::from_millis(5));
    }
    let elapsed = started.elapsed();
    let output = child.wait_with_output().unwrap();
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert!(output.stdout.is_empty(), "{output:?}");
    let diagnostic = serde_json::from_slice(&output.stderr).unwrap();
    (diagnostic, elapsed)
}

fn serve(
    listener: TcpListener,
    response: impl FnOnce(TcpStream) -> usize + Send + 'static,
) -> thread::JoinHandle<usize> {
    thread::spawn(move || {
        let deadline = Instant::now() + WATCHDOG;
        let mut socket = loop {
            match listener.accept() {
                Ok((socket, _)) => break socket,
                Err(error) if error.kind() == io::ErrorKind::WouldBlock => {
                    assert!(Instant::now() < deadline, "client never connected");
                    thread::sleep(Duration::from_millis(5));
                }
                Err(error) => panic!("accept: {error}"),
            }
        };
        socket.set_nonblocking(false).unwrap();
        socket.set_read_timeout(Some(WATCHDOG)).unwrap();
        socket.set_write_timeout(Some(WATCHDOG)).unwrap();
        socket.set_nodelay(true).unwrap();
        let mut request = Vec::new();
        let mut chunk = [0; 512];
        while !request.ends_with(b"\r\n\r\n") {
            let count = socket.read(&mut chunk).unwrap();
            assert!(count > 0 && request.len() <= 4096, "incomplete HTTP request");
            request.extend_from_slice(&chunk[..count]);
        }
        assert!(request.starts_with(b"GET /engine.zip "), "{request:?}");
        response(socket)
    })
}

fn headers(socket: &mut TcpStream, length: u64) {
    write!(socket, "HTTP/1.1 200 OK\r\nContent-Length: {length}\r\nConnection: close\r\n\r\n").unwrap();
}

fn assert_retired(home: &Path) {
    let root = home.join(".cache/yampdf/engine");
    let names: Vec<_> = std::fs::read_dir(root).unwrap()
        .map(|entry| entry.unwrap().file_name()).collect();
    // The stable inode remains for future owners. No marker, scratch, tree, or activation record.
    assert_eq!(names, [".provision.lock"]);
}

#[test]
fn headers_and_trickled_body_timeout_then_the_same_home_can_retry() {
    if !ENGINE_TARGET_SUPPORTED {
        return;
    }
    let home = temp_home();
    let delayed_headers = listener();
    let url = request_url(&delayed_headers);
    let response = serve(delayed_headers, |mut socket| {
        // Keep the response pending until the client closes or the socket watchdog fires.
        match socket.read(&mut [0]) {
            Ok(0) => {}
            Err(error) if error.kind() == io::ErrorKind::ConnectionReset => {}
            result => panic!("expected client to close without headers: {result:?}"),
        }
        0
    });
    let (diagnostic, elapsed) = provision(home.path(), &url, "pinned");
    assert_eq!(diagnostic["code"], "ENGINE_UNAVAILABLE");
    assert!(diagnostic["message"].as_str().unwrap().contains("engine download timed out"));
    assert!(elapsed < Duration::from_secs(3), "{elapsed:?}");
    assert_eq!(response.join().unwrap(), 0);
    assert_retired(home.path());

    let trickled_body = listener();
    let url = request_url(&trickled_body);
    let response = serve(trickled_body, |mut socket| {
        headers(&mut socket, 128);
        let deadline = Instant::now() + WATCHDOG;
        let mut chunks = 0;
        while chunks < 128 && Instant::now() < deadline && socket.write_all(b"x").is_ok() {
            chunks += 1;
            thread::sleep(Duration::from_millis(50));
        }
        chunks
    });
    let (diagnostic, elapsed) = provision(home.path(), &url, "pinned");
    assert_eq!(diagnostic["code"], "ENGINE_UNAVAILABLE");
    assert!(diagnostic["message"].as_str().unwrap().contains("engine download timed out"));
    assert!(elapsed < Duration::from_secs(3), "{elapsed:?}");
    let chunks = response.join().unwrap();
    assert!((2..128).contains(&chunks), "server wrote {chunks} chunks");
    assert_retired(home.path());

    let quick_response = listener();
    let url = request_url(&quick_response);
    let response = serve(quick_response, |mut socket| {
        headers(&mut socket, 3);
        socket.write_all(b"zip").unwrap();
        3
    });
    let (diagnostic, _) = provision(home.path(), &url, "pinned");
    assert_eq!(diagnostic["code"], "ENGINE_VERSION_MISMATCH");
    assert!(diagnostic["message"].as_str().unwrap().contains("checksum mismatch"));
    assert_eq!(response.join().unwrap(), 3);
    assert_retired(home.path());
}

#[test]
fn oversized_archive_is_refused_at_headers_and_offline_makes_no_request() {
    if !ENGINE_TARGET_SUPPORTED {
        return;
    }
    let home = temp_home();
    let offline = listener();
    let (diagnostic, _) = provision(home.path(), &request_url(&offline), "offline");
    assert_eq!(diagnostic["code"], "ENGINE_UNAVAILABLE");
    assert!(diagnostic["message"].as_str().unwrap().contains("offline policy"));
    assert_eq!(offline.accept().unwrap_err().kind(), io::ErrorKind::WouldBlock);
    assert!(!home.path().join(".cache/yampdf/engine").exists());

    let oversized_archive = listener();
    let url = request_url(&oversized_archive);
    let response = serve(oversized_archive, |mut socket| {
        headers(&mut socket, ENGINE_MAX_BYTES + 1);
        0
    });
    let (diagnostic, _) = provision(home.path(), &url, "pinned");
    assert_eq!(diagnostic["code"], "SECURITY_POLICY");
    assert!(diagnostic["message"].as_str().unwrap().contains("download exceeds size cap"));
    assert_eq!(response.join().unwrap(), 0);
    assert_retired(home.path());
}
