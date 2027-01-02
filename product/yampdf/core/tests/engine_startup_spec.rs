//! A failed DevTools startup must stop its own engine and remove its profile.

const OBSERVER: &str = "YAMPDF_STARTUP_TEST_OBSERVER";
const MODE: &str = "YAMPDF_STARTUP_TEST_MODE";

// Compiling this test source without the test harness produces a native fake
// browser. It accepts Chromium's arguments and keeps its socket open for its
// entire lifetime, while deliberately withholding the DevTools URL.
#[cfg(not(test))]
fn main() -> std::io::Result<()> {
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::time::Duration;

    match std::env::var(MODE).as_deref() {
        Ok("exit") => {
            eprintln!("{}", "private-startup-fixture".repeat(1024));
            return Ok(());
        }
        Ok("delayed-devtools") | Ok("devtools") => {
            if std::env::var(MODE).as_deref() == Ok("delayed-devtools") {
                std::thread::sleep(Duration::from_millis(1200));
            }
            eprintln!("DevTools listening on ws://{}/devtools/browser/fixture", std::env::var(OBSERVER).unwrap());
            std::thread::sleep(Duration::from_secs(30));
            return Ok(());
        }
        _ => {}
    }

    let profile = std::env::args()
        .find_map(|arg| arg.strip_prefix("--user-data-dir=").map(str::to_owned))
        .expect("the renderer supplies a profile");
    let mut observer = TcpStream::connect(std::env::var(OBSERVER).unwrap())?;
    observer.set_read_timeout(Some(Duration::from_secs(30)))?;
    writeln!(observer, "{}", std::process::id())?;
    writeln!(observer, "{profile}")?;
    let mut challenge = [0];
    observer.read_exact(&mut challenge)?;
    observer.write_all(&challenge)?;
    // The test releases a leaked fake by closing its end of the socket.
    observer.read(&mut challenge)?;
    Ok(())
}

#[test]
fn a_failed_startup_leaves_no_engine_and_no_profile() {
    proof::run();
}

#[test]
fn a_pre_devtools_exit_is_unavailable_without_leaking_stderr() {
    proof::run_immediate_exit();
}

#[test]
fn startup_deadline_covers_delayed_devtools_and_handshake() {
    proof::run_handshake(false);
}

#[test]
fn a_synthetic_devtools_startup_remains_successful() {
    proof::run_handshake(true);
}

#[cfg(test)]
mod proof {
    use super::{MODE, OBSERVER};
    use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
    use std::net::{Ipv4Addr, TcpListener, TcpStream};
    use std::path::{Path, PathBuf};
    use std::process::{Child, Command};
    use std::thread;
    use std::time::{Duration, Instant};
    use yampdf::engine_service::ApprovedEngine;
    use yampdf::io::process_guard::TempDir;
    use yampdf::render::render_service::RenderSession;

    const CASE: &str = "a_failed_startup_leaves_no_engine_and_no_profile";
    const ENGINE: &str = "YAMPDF_STARTUP_TEST_ENGINE";
    const STARTUP_TIMEOUT_MS: u64 = 3_000;

    struct StartupHost(Child);

    impl Drop for StartupHost {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }

    fn build_fixture(scratch: &Path) -> PathBuf {
        let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/engine_startup_spec.rs");
        let binary = scratch.join(format!("chrome-headless-shell{}", std::env::consts::EXE_SUFFIX));
        let compiler = std::env::var_os("RUSTC").unwrap_or_else(|| "rustc".into());
        let build = Command::new(compiler)
            .arg("--edition=2021")
            .arg(source)
            .arg("-o")
            .arg(&binary)
            .output()
            .expect("compile the native startup fixture");
        assert!(
            build.status.success(),
            "cannot compile the native startup fixture: {}",
            String::from_utf8_lossy(&build.stderr)
        );
        binary
    }

    fn wait_for_fixture(listener: &TcpListener, host: &mut Child, deadline: Instant) -> TcpStream {
        loop {
            match listener.accept() {
                Ok((stream, _)) => return blocking_fixture_stream(stream),
                Err(error) if error.kind() == ErrorKind::WouldBlock => {}
                Err(error) => panic!("cannot accept the startup fixture: {error}"),
            }
            assert!(
                host.try_wait().unwrap().is_none(),
                "startup host exited before the fixture connected"
            );
            assert!(Instant::now() < deadline, "startup fixture never connected");
            thread::sleep(Duration::from_millis(5));
        }
    }

    fn blocking_fixture_stream(stream: TcpStream) -> TcpStream {
        // An accepted socket can inherit the nonblocking listener's mode.
        // The handshake uses blocking reads protected by socket deadlines.
        stream
            .set_nonblocking(false)
            .expect("enable deadline-bound fixture reads");
        stream
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn accepted_nonblocking_fixture_socket_honors_the_read_deadline() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let mut peer = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (mut stream, _) = listener.accept().unwrap();
        // Linux accept normally returns a blocking stream. Force inherited
        // nonblocking mode so the regression can be exercised here.
        stream.set_nonblocking(true).unwrap();
        let mut byte = [0];
        assert_eq!(
            stream.read_exact(&mut byte).unwrap_err().kind(),
            ErrorKind::WouldBlock
        );
        let mut stream = blocking_fixture_stream(stream);
        stream
            .set_read_timeout(Some(Duration::from_millis(100)))
            .unwrap();
        let started = Instant::now();
        let error = stream.read_exact(&mut byte).unwrap_err();
        let elapsed = started.elapsed();
        assert!(matches!(
            error.kind(),
            ErrorKind::WouldBlock | ErrorKind::TimedOut
        ));
        assert!(
            elapsed >= Duration::from_millis(50),
            "fixture read bypassed its deadline after {elapsed:?}"
        );
        peer.write_all(b"x").unwrap();
        stream.read_exact(&mut byte).unwrap();
        assert_eq!(&byte, b"x");
        eprintln!("forced-nonblocking fixture stream honored the read deadline after {elapsed:?}");
    }

    fn wait_for_host(host: &mut Child, deadline: Instant) {
        loop {
            if let Some(status) = host.try_wait().unwrap() {
                assert!(status.success(), "startup fixture host failed: {status}");
                return;
            }
            assert!(Instant::now() < deadline, "startup fixture host exceeded its deadline");
            thread::sleep(Duration::from_millis(5));
        }
    }

    fn fixture_host(case: &str, mode: &str, scratch: &Path, observer: Option<std::net::SocketAddr>) -> StartupHost {
        let profiles = scratch.join("profiles");
        std::fs::create_dir(&profiles).unwrap();
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", case, "--nocapture"])
            .env(ENGINE, build_fixture(scratch))
            .env(MODE, mode)
            .env("TMPDIR", &profiles)
            .env("TMP", &profiles)
            .env("TEMP", &profiles);
        if let Some(observer) = observer { command.env(OBSERVER, observer.to_string()); }
        StartupHost(command.spawn().expect("start isolated startup fixture"))
    }

    pub(super) fn run_immediate_exit() {
        if let Some(binary) = std::env::var_os(ENGINE) {
            let started = Instant::now();
            let engine = ApprovedEngine::explicitly_approved(binary.into());
            let error = RenderSession::start(Some(&engine), 3_000).err().expect("engine exits before DevTools");
            assert_eq!(error.code, "ENGINE_UNAVAILABLE");
            assert!(error.message.contains("before announcing DevTools"));
            assert!(!error.message.contains("private-startup-fixture"));
            assert!(error.message.len() < 256);
            assert!(started.elapsed() < Duration::from_secs(2));
            return;
        }
        let scratch = TempDir::create(&std::env::temp_dir(), "yampdf-startup-exit-").unwrap();
        let mut host = fixture_host("a_pre_devtools_exit_is_unavailable_without_leaking_stderr", "exit", scratch.path(), None);
        wait_for_host(&mut host.0, Instant::now() + Duration::from_secs(5));
        assert_eq!(std::fs::read_dir(scratch.path().join("profiles")).unwrap().count(), 0);
    }

    pub(super) fn run_handshake(success: bool) {
        if let Some(binary) = std::env::var_os(ENGINE) {
            let engine = ApprovedEngine::explicitly_approved(binary.into());
            let started = Instant::now();
            let session = RenderSession::start(Some(&engine), 2_000);
            if success {
                assert!(session.is_ok(), "valid synthetic DevTools handshake must succeed");
            } else {
                let error = session.err().expect("delayed handshake must time out");
                assert_eq!(error.code, "RENDER_TIMEOUT", "{}", error.message);
                assert!(error.message.contains("handshake"));
                assert!(started.elapsed() < Duration::from_millis(2_800), "startup deadlines accumulated: {:?}", started.elapsed());
            }
            return;
        }
        let scratch = TempDir::create(&std::env::temp_dir(), "yampdf-startup-handshake-").unwrap();
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        listener.set_nonblocking(true).unwrap();
        let case = if success { "a_synthetic_devtools_startup_remains_successful" } else { "startup_deadline_covers_delayed_devtools_and_handshake" };
        let mode = if success { "devtools" } else { "delayed-devtools" };
        let mut host = fixture_host(case, mode, scratch.path(), Some(listener.local_addr().unwrap()));
        let deadline = Instant::now() + Duration::from_secs(5);
        let stream = wait_for_fixture(&listener, &mut host.0, deadline);
        stream.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
        stream.set_write_timeout(Some(Duration::from_secs(2))).unwrap();
        if success {
            let mut socket = tungstenite::accept(stream).expect("synthetic DevTools handshake");
            let request = socket.read().expect("Browser.getVersion request").into_text().unwrap();
            let json: serde_json::Value = serde_json::from_str(&request).unwrap();
            assert_eq!(json["method"], "Browser.getVersion");
            socket.send(tungstenite::Message::Text(serde_json::json!({"id": json["id"], "result": {"product":"fixture"}}).to_string().into())).unwrap();
            wait_for_host(&mut host.0, deadline);
        } else {
            // Deliberately leave the accepted TCP socket open without sending
            // a websocket response. It must not get a fresh full timeout.
            wait_for_host(&mut host.0, deadline);
            drop(stream);
        }
        assert_eq!(std::fs::read_dir(scratch.path().join("profiles")).unwrap().count(), 0);
    }

    pub(super) fn run() {
        if let Some(binary) = std::env::var_os(ENGINE) {
            let engine = ApprovedEngine::explicitly_approved(binary.into());
            let error = RenderSession::start(Some(&engine), STARTUP_TIMEOUT_MS)
                .err()
                .expect("the fixture must time out before announcing a DevTools URL");
            assert_eq!(
                error.code, "RENDER_TIMEOUT",
                "unexpected startup error: {}", error.message
            );
            return;
        }

        let scratch = TempDir::create(&std::env::temp_dir(), "yampdf-startup-proof-").unwrap();
        let profiles = scratch.path().join("profiles");
        std::fs::create_dir(&profiles).unwrap();
        let fixture = build_fixture(scratch.path());

        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        listener.set_nonblocking(true).unwrap();
        let mut host = StartupHost(
            Command::new(std::env::current_exe().unwrap())
                .args(["--exact", CASE, "--nocapture"])
                .env(ENGINE, fixture)
                .env(OBSERVER, listener.local_addr().unwrap().to_string())
                .env("TMPDIR", &profiles)
                .env("TMP", &profiles)
                .env("TEMP", &profiles)
                .spawn()
                .expect("start the isolated render session"),
        );
        let started = Instant::now();
        let deadline = started + Duration::from_secs(10);
        let mut browser = BufReader::new(wait_for_fixture(&listener, &mut host.0, deadline));
        browser
            .get_ref()
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        let mut pid = String::new();
        browser.read_line(&mut pid).unwrap();
        let pid: u32 = pid.trim().parse().expect("the fixture reported its PID");
        assert!(pid > 0);
        let mut profile = String::new();
        browser.read_line(&mut profile).unwrap();
        let profile = PathBuf::from(
            profile.strip_suffix('\n').expect("the fixture reported its profile"),
        );
        assert!(profile.is_dir(), "fixture profile must exist at startup: {profile:?}");
        assert_eq!(
            profile.parent().unwrap().canonicalize().unwrap(),
            profiles.canonicalize().unwrap(),
            "fixture started outside its owned profile root"
        );
        assert!(profile
            .file_name().unwrap()
            .to_string_lossy()
            .starts_with("yampdf-rs-session-"));

        let mut reply = [0x9c];
        browser.get_mut().write_all(&reply).unwrap();
        browser.read_exact(&mut reply).expect("fixture did not answer while it was alive");
        assert_eq!(reply, [0x9c]);

        let remaining = deadline.saturating_duration_since(Instant::now());
        assert!(!remaining.is_zero(), "startup observation deadline expired");
        browser.get_ref().set_read_timeout(Some(remaining)).unwrap();
        let exited = browser.read(&mut reply);
        assert!(
            matches!(exited, Ok(0)) || matches!(&exited, Err(error) if error.kind() == ErrorKind::ConnectionReset),
            "fixture PID {pid} did not close its lifetime socket after startup failure: {exited:?}"
        );

        let status = loop {
            if let Some(status) = host.0.try_wait().unwrap() {
                break status;
            }
            assert!(
                Instant::now() < deadline,
                "startup host did not finish after fixture PID {pid} exited"
            );
            thread::sleep(Duration::from_millis(5));
        };
        assert!(status.success(), "startup host did not report RENDER_TIMEOUT: {status}");
        assert!(!profile.exists(), "fixture PID {pid} exited but its profile remains: {profile:?}");
        eprintln!(
            "startup timeout stopped fixture PID {pid} and removed its owned profile after {:?}",
            started.elapsed()
        );
    }
}
