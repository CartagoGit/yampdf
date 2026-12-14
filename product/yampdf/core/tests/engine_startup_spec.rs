//! A failed DevTools startup must stop its own engine and remove its profile.

const OBSERVER: &str = "YAMPDF_STARTUP_TEST_OBSERVER";

// Compiling this test source without the test harness produces a native fake
// browser. It accepts Chromium's arguments and keeps its socket open for its
// entire lifetime, while deliberately withholding the DevTools URL.
#[cfg(not(test))]
fn main() -> std::io::Result<()> {
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::time::Duration;

    let profile = std::env::args()
        .find_map(|arg| arg.strip_prefix("--user-data-dir=").map(str::to_owned))
        .expect("the renderer supplies a profile");
    if std::env::var_os("YAMPDF_STARTUP_TEST_EXIT").is_some() {
        return Ok(());
    }
    if let Ok(url) = std::env::var("YAMPDF_STARTUP_TEST_URL") {
        eprintln!("DevTools listening on {url}");
        loop { std::thread::sleep(std::time::Duration::from_secs(60)); }
    }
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

#[cfg(test)]
mod proof {
    use super::OBSERVER;
    use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
    use std::net::{Ipv4Addr, TcpListener, TcpStream};
    use std::path::{Path, PathBuf};
    use std::process::{Child, Command};
    use std::thread;
    use std::time::{Duration, Instant};
    use tungstenite::{accept, Message};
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

    pub(super) fn run() {
        if let Some(binary) = std::env::var_os(ENGINE) {
            let engine = ApprovedEngine::explicitly_approved(binary.into());
            if std::env::var_os("YAMPDF_STARTUP_TEST_URL").is_some() {
                RenderSession::start(Some(&engine), STARTUP_TIMEOUT_MS).expect("synthetic CDP startup must succeed");
                return;
            }
            let error = RenderSession::start(Some(&engine), STARTUP_TIMEOUT_MS)
                .err()
                .expect("the fixture must time out before announcing a DevTools URL");
			let expected = if std::env::var_os("YAMPDF_STARTUP_TEST_EXIT").is_some() { "ENGINE_UNAVAILABLE" } else { "RENDER_TIMEOUT" };
			assert_eq!(
				error.code, expected,
                "unexpected startup error: {}", error.message
            );
            return;
        }

        let scratch = TempDir::create(&std::env::temp_dir(), "yampdf-startup-proof-").unwrap();
        let profiles = scratch.path().join("profiles");
        std::fs::create_dir(&profiles).unwrap();
        let fixture = build_fixture(scratch.path());

        let cdp = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        cdp.set_nonblocking(true).unwrap();
        let cdp_url = format!("ws://{}/devtools/browser/test", cdp.local_addr().unwrap());
        let cdp_thread = thread::spawn(move || {
            let deadline = Instant::now() + Duration::from_secs(8);
            loop {
                match cdp.accept() {
                    Ok((stream, _)) => {
                        let mut ws = accept(stream).expect("synthetic CDP handshake");
                        let _ = ws.read();
                        ws.send(Message::Text(r#"{"id":1,"result":{"product":"synthetic"}}"#.into())).unwrap();
                        return;
                    }
                    Err(error) if error.kind() == ErrorKind::WouldBlock && Instant::now() < deadline => thread::sleep(Duration::from_millis(5)),
                    Err(error) => panic!("synthetic CDP listener failed: {error}"),
                }
            }
        });

        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        listener.set_nonblocking(true).unwrap();
        let mut host = StartupHost(
            Command::new(std::env::current_exe().unwrap())
                .args(["--exact", CASE, "--nocapture"])
                .env(ENGINE, &fixture)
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
        let exited = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", CASE, "--nocapture"])
            .env(ENGINE, &fixture)
            .env("YAMPDF_STARTUP_TEST_EXIT", "1")
            .status()
            .expect("start the immediate-exit startup probe");
        assert!(exited.success(), "immediate-exit startup probe failed: {exited}");
        let success = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", CASE, "--nocapture"])
            .env(ENGINE, &fixture)
            .env("YAMPDF_STARTUP_TEST_URL", &cdp_url)
            .status().expect("start the synthetic CDP success probe");
        assert!(success.success(), "synthetic CDP success probe failed: {success}");
        cdp_thread.join().expect("synthetic CDP listener completed");
        eprintln!(
            "startup timeout stopped fixture PID {pid} and removed its owned profile after {:?}",
            started.elapsed()
        );
    }
}
