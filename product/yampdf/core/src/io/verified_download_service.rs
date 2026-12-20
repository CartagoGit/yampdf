//! Bounded streaming downloads shared by the managed engine and Sass runtime.
use std::fs::{self, File, OpenOptions};
use std::io::{self, ErrorKind, Read, Write};
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine as _;
use sha2::{Digest, Sha256};
use url::Url;

use crate::contract::errors_constant::{YamPdfError, IO_ERROR, SECURITY_POLICY};

pub(crate) struct DownloadPolicy<'a> {
    pub operation: &'static str,
    pub transport_error_code: &'static str,
    pub timeout_ms: u64,
    pub connect_timeout_ms: u64,
    pub max_bytes: u64,
    pub expected_bytes: Option<u64>,
    pub expected_sha256: Option<&'a str>,
    pub create_new: bool,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

const MAX_CERT_FILE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_CERT_DIR_ENTRIES: usize = 1024;
const MAX_CERT_DIR_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Default)]
struct TransportSettings {
    http_proxy: Option<String>,
    https_proxy: Option<String>,
    all_proxy: Option<String>,
    no_proxy: Option<String>,
    cert_file: Option<PathBuf>,
    cert_dir: Option<PathBuf>,
}

impl TransportSettings {
    fn from_process_env() -> Result<Self, ()> {
        Self::from_values(|name| {
            let Some(value) = std::env::var_os(name) else {
                return Ok(None);
            };
            let value = value.into_string().map_err(|_| ())?;
            if value.trim().is_empty() {
                Ok(None)
            } else {
                Ok(Some(value))
            }
        })
    }

    fn from_values(mut value: impl FnMut(&str) -> Result<Option<String>, ()>) -> Result<Self, ()> {
        Ok(Self {
            http_proxy: value("HTTP_PROXY")?,
            https_proxy: value("HTTPS_PROXY")?,
            all_proxy: value("ALL_PROXY")?,
            no_proxy: value("NO_PROXY")?,
            cert_file: value("SSL_CERT_FILE")?.map(PathBuf::from),
            cert_dir: value("SSL_CERT_DIR")?.map(PathBuf::from),
        })
    }
}

fn configuration_error(policy: &DownloadPolicy<'_>, message: &'static str) -> YamPdfError {
    YamPdfError::new(policy.transport_error_code, policy.operation, message)
}

fn target_uses_proxy(url: &str, settings: &TransportSettings) -> Result<Option<String>, ()> {
    let target = Url::parse(url).map_err(|_| ())?;
    if settings.no_proxy.as_deref().is_some_and(|list| no_proxy_matches(&target, list)) {
        return Ok(None);
    }
    let proxy = match target.scheme() {
        "https" => settings.https_proxy.as_ref().or(settings.all_proxy.as_ref()),
        "http" => settings.http_proxy.as_ref().or(settings.all_proxy.as_ref()),
        _ => None,
    };
    Ok(proxy.cloned())
}

fn no_proxy_matches(target: &Url, list: &str) -> bool {
    let Some(target_host) = target.host_str() else {
        return false;
    };
    let target_port = target.port_or_known_default();
    list.split(|character: char| character == ',' || character.is_ascii_whitespace())
        .filter(|entry| !entry.is_empty())
        .any(|entry| {
            let entry = entry.trim();
            if entry == "*" {
                return true;
            }
            let Some((host, port)) = no_proxy_entry(entry) else {
                return false;
            };
            if port.is_some_and(|port| Some(port) != target_port) {
                return false;
            }
            host_matches(target_host, host)
        })
}

fn no_proxy_entry(entry: &str) -> Option<(&str, Option<u16>)> {
    if let Some(after_open) = entry.strip_prefix('[') {
        let close = after_open.find(']')?;
        let host = &after_open[..close];
        let suffix = &after_open[close + 1..];
        let port = if suffix.is_empty() {
            None
        } else {
            Some(suffix.strip_prefix(':')?.parse().ok()?)
        };
        return Some((host, port));
    }
    if entry.matches(':').count() == 1 {
        let (host, value) = entry.split_once(':')?;
        if !host.is_empty() && value.bytes().all(|byte| byte.is_ascii_digit()) {
            return Some((host, Some(value.parse().ok()?)));
        }
    }
    Some((entry, None))
}

fn host_matches(target: &str, entry: &str) -> bool {
    let target = target.trim_matches(['[', ']']).trim_end_matches('.');
    let entry = entry
        .trim_matches(['[', ']'])
        .trim_start_matches("*.")
        .trim_start_matches('.')
        .trim_end_matches('.');
    if let (Ok(target), Ok(entry)) = (target.parse::<IpAddr>(), entry.parse::<IpAddr>()) {
        return target == entry;
    }
    let target = target.to_ascii_lowercase();
    let entry = entry.to_ascii_lowercase();
    target == entry || target.ends_with(&format!(".{entry}"))
}

fn parse_pem_certificates(contents: &[u8]) -> Result<Vec<Vec<u8>>, ()> {
    let contents = std::str::from_utf8(contents).map_err(|_| ())?;
    const BEGIN: &str = "-----BEGIN CERTIFICATE-----";
    const END: &str = "-----END CERTIFICATE-----";
    let mut remaining = contents;
    let mut certificates = Vec::new();
    while let Some(begin) = remaining.find(BEGIN) {
        remaining = &remaining[begin + BEGIN.len()..];
        let end = remaining.find(END).ok_or(())?;
        let encoded = remaining[..end]
            .chars()
            .filter(|character| !character.is_ascii_whitespace())
            .collect::<String>();
        let certificate = BASE64.decode(encoded).map_err(|_| ())?;
        if certificate.is_empty() {
            return Err(());
        }
        certificates.push(certificate);
        remaining = &remaining[end + END.len()..];
    }
    if certificates.is_empty() {
        return Err(());
    }
    Ok(certificates)
}

fn read_bounded_file(path: &Path) -> Result<Vec<u8>, ()> {
    let file = File::open(path).map_err(|_| ())?;
    let metadata = file.metadata().map_err(|_| ())?;
    if !metadata.is_file() || metadata.len() > MAX_CERT_FILE_BYTES {
        return Err(());
    }
    let mut contents = Vec::new();
    file.take(MAX_CERT_FILE_BYTES + 1)
        .read_to_end(&mut contents)
        .map_err(|_| ())?;
    if contents.len() as u64 > MAX_CERT_FILE_BYTES {
        return Err(());
    }
    Ok(contents)
}

fn configured_certificates(settings: &TransportSettings) -> Result<Option<Vec<Vec<u8>>>, ()> {
    if settings.cert_file.is_none() && settings.cert_dir.is_none() {
        return Ok(None);
    }
    let mut certificates = Vec::new();
    if let Some(path) = &settings.cert_file {
        certificates.extend(parse_pem_certificates(&read_bounded_file(path)?)?);
    }
    if let Some(path) = &settings.cert_dir {
        let entries = fs::read_dir(path)
            .map_err(|_| ())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|_| ())?;
        if entries.len() > MAX_CERT_DIR_ENTRIES {
            return Err(());
        }
        let mut entries = entries;
        entries.sort_by_key(|entry| entry.file_name());
        let mut total_bytes = 0u64;
        for entry in entries {
            let metadata = fs::metadata(entry.path()).map_err(|_| ())?;
            if !metadata.is_file() {
                continue;
            }
            let contents = read_bounded_file(&entry.path())?;
            total_bytes = total_bytes
                .checked_add(contents.len() as u64)
                .ok_or(())?;
            if total_bytes > MAX_CERT_DIR_BYTES {
                return Err(());
            }
            if !contents
                .windows(b"-----BEGIN CERTIFICATE-----".len())
                .any(|window| window == b"-----BEGIN CERTIFICATE-----")
            {
                continue;
            }
            certificates.extend(parse_pem_certificates(&contents)?);
        }
    }
    if certificates.is_empty() {
        return Err(());
    }
    Ok(Some(certificates))
}

fn configured_tls(
    settings: &TransportSettings,
) -> Result<Option<Arc<ureq::rustls::ClientConfig>>, ()> {
    let Some(certificates) = configured_certificates(settings)? else {
        return Ok(None);
    };
    let mut roots = ureq::rustls::RootCertStore {
        roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
    };
    for certificate in certificates {
        roots.add(ureq::rustls::pki_types::CertificateDer::from(certificate)).map_err(|_| ())?;
    }
    // Pin the same ring provider used by ureq rather than process-global provider selection.
    #[allow(deprecated)]
    let config = ureq::rustls::ClientConfig::builder_with_provider(
        ureq::rustls::crypto::ring::default_provider().into(),
    )
    .with_protocol_versions(&[&ureq::rustls::version::TLS12, &ureq::rustls::version::TLS13])
    .map_err(|_| ())?
    .with_root_certificates(roots)
    .with_no_client_auth();
    Ok(Some(Arc::new(config)))
}

fn configured_agent(
    url: &str,
    settings: &TransportSettings,
    policy: &DownloadPolicy<'_>,
    timeout: Duration,
    connect_timeout: Duration,
    tls: Option<Arc<ureq::rustls::ClientConfig>>,
) -> Result<ureq::Agent, YamPdfError> {
    let proxy = target_uses_proxy(url, settings)
        .map_err(|_| configuration_error(policy, "download URL or proxy configuration is invalid"))?;
    let mut builder = ureq::builder()
        .timeout(timeout)
        .timeout_connect(connect_timeout)
        .redirects(0);
    if let Some(proxy) = proxy {
        if proxy
            .split_once("://")
            .is_some_and(|(scheme, _)| scheme != "http")
        {
            return Err(configuration_error(
                policy,
                "configured proxy settings are invalid",
            ));
        }
        let proxy = ureq::Proxy::new(proxy)
            .map_err(|_| configuration_error(policy, "configured proxy settings are invalid"))?;
        builder = builder.proxy(proxy);
    }
    if let Some(tls) = tls {
        builder = builder.tls_config(tls);
    }
    Ok(builder.build())
}

struct RemoveOnDrop<'a> {
    path: &'a Path,
    file: Option<File>,
    keep: bool,
}

impl Drop for RemoveOnDrop<'_> {
    fn drop(&mut self) {
        self.file.take();
        if !self.keep {
            let _ = fs::remove_file(self.path);
        }
    }
}

/// Stream one response to a file while enforcing the body deadline, size cap,
/// optional exact length/hash, and SHA-256 calculation.
pub(crate) fn download(
    url: &str,
    destination: &Path,
    policy: DownloadPolicy<'_>,
) -> Result<String, YamPdfError> {
    download_controlled(url, destination, policy, || Ok(()))
}

/// The engine supplies its overall provisioning checkpoint; the Sass caller
/// continues to use its own bounded download with the same transport rules.
pub(crate) fn download_controlled(
    url: &str,
    destination: &Path,
    policy: DownloadPolicy<'_>,
    checkpoint: impl Fn() -> Result<(), YamPdfError>,
) -> Result<String, YamPdfError> {
    checkpoint()?;
    let timeout = Duration::from_millis(policy.timeout_ms);
    let connect_ms = policy.connect_timeout_ms.min(policy.timeout_ms);
    let settings = TransportSettings::from_process_env()
        .map_err(|_| configuration_error(&policy, "download transport configuration is invalid"))?;
    download_with_settings(url, destination, policy, &settings, timeout, Duration::from_millis(connect_ms), checkpoint)
}

fn download_with_settings(
    url: &str,
    destination: &Path,
    policy: DownloadPolicy<'_>,
    settings: &TransportSettings,
    timeout: Duration,
    connect_timeout: Duration,
    checkpoint: impl Fn() -> Result<(), YamPdfError>,
) -> Result<String, YamPdfError> {
    let deadline = Instant::now() + timeout;
    let timed_out = || YamPdfError::new(
        policy.transport_error_code,
        policy.operation,
        format!(
            "{} download timed out (request budget {} ms, TCP connect budget {} ms)",
            policy.operation,
            policy.timeout_ms,
            connect_timeout.as_millis()
        ),
    );
    let download_error = |context: &str, error: &(dyn std::error::Error + 'static)| {
        let socket_timed_out = std::iter::successors(Some(error), |cause| cause.source())
            .filter_map(|cause| cause.downcast_ref::<io::Error>())
            .any(|cause| cause.kind() == ErrorKind::TimedOut);
        if socket_timed_out || Instant::now() >= deadline {
            timed_out()
        } else {
            YamPdfError::new(
                policy.transport_error_code,
                policy.operation,
                format!("{context} (transport error)"),
            )
        }
    };
    let check_deadline = || {
        checkpoint()?;
        if Instant::now() >= deadline {
            Err(timed_out())
        } else {
            Ok(())
        }
    };
    let size_limit = || YamPdfError::new(
        SECURITY_POLICY,
        policy.operation,
        format!(
            "download exceeds size cap ({} bytes)",
            policy.max_bytes
        ),
    );

    let tls = configured_tls(settings)
        .map_err(|_| configuration_error(&policy, "configured certificate trust store is invalid or unavailable"))?;
    check_deadline()?;
    let mut current = Url::parse(url)
        .map_err(|_| configuration_error(&policy, "download URL is invalid"))?;
    if !matches!(current.scheme(), "http" | "https")
        || !current.username().is_empty()
        || current.password().is_some()
    {
        return Err(configuration_error(&policy, "download URL is not an allowed HTTP(S) target"));
    }
    let mut redirects = 0u32;
    let response = loop {
        check_deadline()?;
        let remaining = deadline.saturating_duration_since(Instant::now());
        let agent = configured_agent(
            current.as_str(),
            settings,
            &policy,
            remaining,
            connect_timeout.min(remaining),
            tls.clone(),
        )?;
        let result = agent.get(current.as_str()).call();
        check_deadline()?;
        let response = match result {
            Ok(response) => response,
            Err(ureq::Error::Status(_, response)) => response,
            Err(error) => return Err(download_error("download failed", &error)),
        };
        let status = response.status();
        if matches!(status, 301 | 302 | 303 | 307 | 308) {
            if redirects >= 5 {
                return Err(configuration_error(
                    &policy,
                    "download redirected too many times",
                ));
            }
            let location = response
                .header("Location")
                .ok_or_else(|| configuration_error(&policy, "download redirect has no target"))?;
            let next = current
                .join(location)
                .map_err(|_| configuration_error(&policy, "download redirect target is invalid"))?;
            if !matches!(next.scheme(), "http" | "https")
                || (current.scheme() == "https" && next.scheme() != "https")
                || !next.username().is_empty()
                || next.password().is_some()
            {
                return Err(configuration_error(
                    &policy,
                    "download redirect target is not an allowed HTTP(S) target",
                ));
            }
            current = next;
            redirects += 1;
            continue;
        }
        if !(200..300).contains(&status) {
            return Err(configuration_error(&policy, "download returned a non-success status"));
        }
        break response;
    };
    check_deadline()?;
    if response.header("Transfer-Encoding").is_none() {
        if let Some(length) = response.header("Content-Length").and_then(|value| value.parse::<u64>().ok()) {
            if length > policy.max_bytes {
                return Err(size_limit());
            }
            if policy.expected_bytes.is_some_and(|expected| expected != length) {
                return Err(YamPdfError::new(
                    SECURITY_POLICY,
                    policy.operation,
                    "archive length does not match its manifest",
                ));
            }
        }
    }
    let mut reader = response.into_reader();
    let mut options = OpenOptions::new();
    options.write(true);
    if policy.create_new {
        options.create_new(true);
    } else {
        options.create(true).truncate(true);
    }
    let file: File = options.open(destination)
        .map_err(|error| YamPdfError::new(IO_ERROR, policy.operation, format!("download staging: {error}")))?;
    let mut cleanup = RemoveOnDrop { path: destination, file: Some(file), keep: false };
    let mut hasher = Sha256::new();
    let mut received = 0u64;
    let mut chunk = [0u8; 65536];
    loop {
        check_deadline()?;
        let result = reader.read(&mut chunk);
        // A synchronous socket read cannot observe the cancellation flag
        // while blocked. Preserve cancellation even when the OS returns a
        // transport error at the end of the remaining request budget.
        check_deadline()?;
        let n = result.map_err(|error| download_error("download read", &error))?;
        if n == 0 {
            break;
        }
        received = received.checked_add(n as u64).ok_or_else(size_limit)?;
        if received > policy.max_bytes
            || policy.expected_bytes.is_some_and(|expected| received > expected)
        {
            return Err(size_limit());
        }
        hasher.update(&chunk[..n]);
        cleanup
            .file
            .as_mut()
            .expect("download stage remains open")
            .write_all(&chunk[..n])
            .map_err(|error| YamPdfError::new(IO_ERROR, policy.operation, format!("download write: {error}")))?;
    }
    if policy.expected_bytes.is_some_and(|expected| received != expected) {
        return Err(YamPdfError::new(SECURITY_POLICY, policy.operation, "archive length does not match its manifest"));
    }
    let digest = hex(&hasher.finalize());
    if policy.expected_sha256.is_some_and(|expected| digest != expected) {
        return Err(YamPdfError::new(SECURITY_POLICY, policy.operation, "archive checksum mismatch"));
    }
    check_deadline()?;
    cleanup
        .file
        .as_mut()
        .expect("download stage remains open")
        .sync_all()
        .map_err(|error| YamPdfError::new(IO_ERROR, policy.operation, format!("download sync: {error}")))?;
    check_deadline()?;
    cleanup.keep = true;
    Ok(digest)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::net::{TcpListener, TcpStream};
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::thread::{self, JoinHandle};

    const SERVER_PEM: &[u8] = include_bytes!("../../tests/fixtures/download/server.pem");
    const SERVER_KEY_PEM: &[u8] = include_bytes!("../../tests/fixtures/download/server-key.pem");
    const ARCHIVE: &[u8] = b"synthetic pinned runtime archive";

    struct TestDirectory(PathBuf);

    impl TestDirectory {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let path = std::env::temp_dir().join(format!(
                "yampdf-verified-download-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed),
            ));
            fs::create_dir(&path).expect("test directory creation must succeed");
            Self(path)
        }

        fn path(&self, name: &str) -> PathBuf {
            self.0.join(name)
        }
    }

    impl Drop for TestDirectory {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    struct HttpFixture {
        url: String,
        proxy_url: String,
        requests: Arc<std::sync::Mutex<Vec<String>>>,
        stop: Arc<std::sync::atomic::AtomicBool>,
        handle: Option<JoinHandle<()>>,
    }

    impl HttpFixture {
        fn start(body: &'static [u8]) -> Self {
            Self::start_response(200, None, body, Duration::ZERO)
        }

        fn delayed_body(body: &'static [u8], delay: Duration) -> Self {
            Self::start_response(200, None, body, delay)
        }

        fn redirect(location: String) -> Self {
            Self::start_response(302, Some(location), b"", Duration::ZERO)
        }

        fn start_response(status: u16, location: Option<String>, body: &'static [u8], delay: Duration) -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").expect("fixture listener must bind");
            listener.set_nonblocking(true).expect("fixture listener must be nonblocking");
            let address = listener.local_addr().expect("fixture address must be available");
            let requests = Arc::new(std::sync::Mutex::new(Vec::new()));
            let recorded = requests.clone();
            let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
            let stopped = stop.clone();
            let handle = thread::spawn(move || {
                let deadline = Instant::now() + Duration::from_secs(3);
                loop {
                    match listener.accept() {
                        Ok((mut stream, _)) => {
                            stream.set_read_timeout(Some(Duration::from_secs(2))).ok();
                            let mut reader = BufReader::new(&mut stream);
                            let mut first_line = String::new();
                            if reader.read_line(&mut first_line).is_ok() {
                                recorded
                                    .lock()
                                    .expect("request log lock must succeed")
                                    .push(first_line.trim().to_owned());
                            }
                            let mut line = String::new();
                            loop {
                                line.clear();
                                if reader.read_line(&mut line).is_err()
                                    || line == "\r\n"
                                    || line.is_empty()
                                {
                                    break;
                                }
                            }
                            let status_text = if status == 302 {
                                "Found"
                            } else {
                                "OK"
                            };
                            let location_header = location
                                .as_ref()
                                .map(|value| format!("Location: {value}\r\n"))
                                .unwrap_or_default();
                            let mut response = format!("HTTP/1.1 {status} {status_text}\r\n");
                            response.push_str(&location_header);
                            response.push_str(&format!(
                                "Content-Length: {}\r\nConnection: close\r\n\r\n",
                                body.len()
                            ));
                            let writer = reader.get_mut();
                            let _ = writer.write_all(response.as_bytes());
                            thread::sleep(delay);
                            let _ = writer.write_all(body);
                            return;
                        }
                        Err(error)
                            if error.kind() == ErrorKind::WouldBlock
                                && Instant::now() < deadline
                                && !stopped.load(Ordering::Relaxed) =>
                        {
                            thread::sleep(Duration::from_millis(5));
                        }
                        _ => return,
                    }
                }
            });
            Self {
                url: format!("http://{address}/archive"),
                proxy_url: format!("http://{address}"),
                requests,
                stop,
                handle: Some(handle),
            }
        }

        fn requests(&self) -> Vec<String> {
            self.requests
                .lock()
                .expect("request log lock must succeed")
                .clone()
        }

        fn finish(&mut self) {
            self.stop.store(true, Ordering::Relaxed);
            if let Some(handle) = self.handle.take() {
                handle.join().expect("HTTP fixture must stop");
            }
        }
    }

    impl Drop for HttpFixture {
        fn drop(&mut self) {
            self.finish();
        }
    }

    struct TlsFixture {
        url: String,
        handle: Option<JoinHandle<()>>,
    }

    impl TlsFixture {
        fn start() -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").expect("TLS fixture listener must bind");
            let address = listener.local_addr().expect("TLS fixture address must be available");
            let certificate = parse_pem_certificates(SERVER_PEM)
                .expect("server certificate PEM is valid")
                .remove(0);
            let key = pem_block(
                SERVER_KEY_PEM,
                "-----BEGIN PRIVATE KEY-----",
                "-----END PRIVATE KEY-----",
            )
                .expect("server private key PEM is valid");
            let key = ureq::rustls::pki_types::PrivateKeyDer::Pkcs8(
                ureq::rustls::pki_types::PrivatePkcs8KeyDer::from(key),
            );
            #[allow(deprecated)]
            let config = ureq::rustls::ServerConfig::builder_with_provider(
                ureq::rustls::crypto::ring::default_provider().into(),
            )
            .with_protocol_versions(&[&ureq::rustls::version::TLS12, &ureq::rustls::version::TLS13])
            .expect("TLS fixture protocol versions are supported")
            .with_no_client_auth()
            .with_single_cert(vec![ureq::rustls::pki_types::CertificateDer::from(certificate)], key)
            .expect("TLS fixture certificate and key match");
            let handle = thread::spawn(move || {
                let Ok((stream, _)) = listener.accept() else {
                    return;
                };
                serve_tls(stream, Arc::new(config));
            });
            Self {
                url: format!("https://127.0.0.1:{}/archive", address.port()),
                handle: Some(handle),
            }
        }

        fn finish(&mut self) {
            if let Some(handle) = self.handle.take() {
                handle.join().expect("TLS fixture must stop");
            }
        }
    }

    impl Drop for TlsFixture {
        fn drop(&mut self) {
            self.finish();
        }
    }

    fn serve_tls(stream: TcpStream, config: Arc<ureq::rustls::ServerConfig>) {
        stream.set_read_timeout(Some(Duration::from_secs(2))).ok();
        let connection = ureq::rustls::ServerConnection::new(config).expect("TLS fixture connection must initialize");
        let mut stream = ureq::rustls::StreamOwned::new(connection, stream);
        let mut request = Vec::new();
        let mut byte = [0u8; 1];
        while request.len() < 16 * 1024 {
            match stream.read(&mut byte) {
                Ok(0) | Err(_) => return,
                Ok(_) => request.push(byte[0]),
            }
            if request.ends_with(b"\r\n\r\n") {
                break;
            }
        }
        let response = format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", ARCHIVE.len());
        let _ = stream.write_all(response.as_bytes());
        let _ = stream.write_all(ARCHIVE);
    }

    fn pem_block(pem: &[u8], begin: &str, end: &str) -> Result<Vec<u8>, ()> {
        let pem = std::str::from_utf8(pem).map_err(|_| ())?;
        let start = pem.find(begin).ok_or(())? + begin.len();
        let stop = pem[start..].find(end).ok_or(())? + start;
        let encoded = pem[start..stop]
            .chars()
            .filter(|character| !character.is_ascii_whitespace())
            .collect::<String>();
        BASE64.decode(encoded).map_err(|_| ())
    }

    fn policy(expected_sha256: Option<&str>) -> DownloadPolicy<'_> {
        DownloadPolicy {
            operation: "verified_download_test",
            transport_error_code: "TEST_TRANSPORT",
            timeout_ms: 2_000,
            connect_timeout_ms: 1_000,
            max_bytes: 4096,
            expected_bytes: Some(ARCHIVE.len() as u64),
            expected_sha256,
            create_new: true,
        }
    }

    fn digest(bytes: &[u8]) -> String {
        hex(&Sha256::digest(bytes))
    }

    fn download_fixture(
        url: &str,
        destination: &Path,
        settings: &TransportSettings,
        expected_sha256: Option<&str>,
    ) -> Result<String, YamPdfError> {
        download_with_settings(
            url,
            destination,
            policy(expected_sha256),
            settings,
            Duration::from_secs(2),
            Duration::from_secs(1),
            || Ok(()),
        )
    }

    fn fixture_path(name: &str) -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/download").join(name)
    }

    #[test]
    fn cancellation_after_receiving_bytes_removes_private_download_stage() {
        static BODY: [u8; 131_072] = [b'x'; 131_072];
        let destination = TestDirectory::new();
        let path = destination.path("cancelled.zip");
        let fixture = HttpFixture::start(&BODY);
        let mut policy = policy(None);
        policy.max_bytes = BODY.len() as u64;
        policy.expected_bytes = Some(BODY.len() as u64);
        let error = download_with_settings(&fixture.url, &path, policy, &TransportSettings::default(), Duration::from_secs(2), Duration::from_secs(1), || {
            if fs::metadata(&path).is_ok_and(|metadata| metadata.len() > 0) {
                return Err(YamPdfError::new(crate::contract::errors_constant::CANCELLED, "engine", "cancelled test download"));
            }
            Ok(())
        }).unwrap_err();
        assert_eq!(error.code, "CANCELLED");
        assert!(!path.exists());
        assert_eq!(fixture.requests().len(), 1);
    }

    #[test]
    fn slow_valid_body_succeeds_and_blocked_body_reports_cancellation_by_request_budget() {
        let directory = TestDirectory::new();
        let path = directory.path("slow.zip");
        let fixture = HttpFixture::delayed_body(ARCHIVE, Duration::from_millis(150));
        let expected = digest(ARCHIVE);
        let actual = download_with_settings(&fixture.url, &path, policy(Some(&expected)),
            &TransportSettings::default(), Duration::from_secs(2), Duration::from_secs(1), || Ok(())).unwrap();
        assert_eq!(actual, expected);
        assert_eq!(fs::read(&path).unwrap(), ARCHIVE);

        let cancelled = directory.path("cancelled.zip");
        let fixture = HttpFixture::delayed_body(ARCHIVE, Duration::from_millis(700));
        let first_body_checkpoint = std::cell::Cell::new(None::<Instant>);
        let started = Instant::now();
        let error = download_with_settings(&fixture.url, &cancelled, policy(None),
            &TransportSettings::default(), Duration::from_millis(300), Duration::from_millis(200), || {
                if cancelled.exists() {
                    let body_started = first_body_checkpoint.get().unwrap_or_else(|| {
                        let time = Instant::now();
                        first_body_checkpoint.set(Some(time));
                        time
                    });
                    if body_started.elapsed() >= Duration::from_millis(40) {
                        return Err(YamPdfError::new(crate::contract::errors_constant::CANCELLED, "engine", "cancelled blocked download"));
                    }
                }
                Ok(())
            }).unwrap_err();
        assert_eq!(error.code, "CANCELLED");
        assert!(started.elapsed() < Duration::from_secs(2));
        assert!(!cancelled.exists());
    }

    #[test]
    fn verified_download_uses_explicit_proxy_without_contacting_origin() {
        let mut proxy = HttpFixture::start(ARCHIVE);
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let configured = [
            ("HTTP_PROXY", proxy.proxy_url.clone()),
            ("http_proxy", "http://ignored.invalid:8000".to_owned()),
        ].into_iter().collect::<std::collections::HashMap<_, _>>();
        let settings = TransportSettings::from_values(|name| Ok(configured.get(name).cloned()))
            .expect("documented uppercase proxy environment must parse");
        let expected = digest(ARCHIVE);
        let actual = download_fixture("http://origin.invalid/archive", &destination, &settings, Some(&expected))
            .expect("explicit proxy must serve the local fixture response");
        proxy.finish();
        assert_eq!(actual, expected);
        assert_eq!(fs::read(destination).unwrap(), ARCHIVE);
        assert_eq!(proxy.requests().len(), 1);
        assert!(proxy.requests()[0].contains("http://origin.invalid/archive"));
    }

    #[test]
    fn verified_download_reads_only_documented_uppercase_transport_environment() {
        let configured = [
            ("HTTPS_PROXY", "http://secure-proxy.invalid:8443"),
            ("ALL_PROXY", "http://fallback.invalid:8080"),
            ("NO_PROXY", ".internal.example,127.0.0.1:8081"),
            ("SSL_CERT_FILE", "/etc/yampdf/custom-roots.pem"),
            ("SSL_CERT_DIR", "/etc/yampdf/custom-roots"),
            ("https_proxy", "http://ignored.invalid:9999"),
        ].into_iter().map(|(key, value)| (key, value.to_owned())).collect::<std::collections::HashMap<_, _>>();
        let settings = TransportSettings::from_values(|name| Ok(configured.get(name).cloned())).unwrap();
        assert_eq!(settings.https_proxy.as_deref(), Some("http://secure-proxy.invalid:8443"));
        assert_eq!(settings.all_proxy.as_deref(), Some("http://fallback.invalid:8080"));
        assert_eq!(settings.no_proxy.as_deref(), Some(".internal.example,127.0.0.1:8081"));
        assert_eq!(settings.cert_file.as_deref(), Some(Path::new("/etc/yampdf/custom-roots.pem")));
        assert_eq!(settings.cert_dir.as_deref(), Some(Path::new("/etc/yampdf/custom-roots")));
        assert_eq!(target_uses_proxy("https://assets.internal.example/data", &settings).unwrap(), None);
    }

    #[test]
    fn verified_download_no_proxy_bypasses_proxy_for_matching_host() {
        let mut origin = HttpFixture::start(ARCHIVE);
        let mut proxy = HttpFixture::start(b"proxy must not receive bypassed request");
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let settings = TransportSettings {
            http_proxy: Some(proxy.proxy_url.clone()),
            no_proxy: Some("127.0.0.1".to_owned()),
            ..TransportSettings::default()
        };
        let expected = digest(ARCHIVE);
        download_fixture(&origin.url, &destination, &settings, Some(&expected))
            .expect("matching NO_PROXY host must connect directly");
        origin.finish();
        proxy.finish();
        assert_eq!(origin.requests().len(), 1);
        assert!(proxy.requests().is_empty());
    }

    #[test]
    fn verified_download_rechecks_no_proxy_after_redirect() {
        let mut origin = HttpFixture::start(ARCHIVE);
        let mut proxy = HttpFixture::redirect(origin.url.clone());
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let settings = TransportSettings {
            http_proxy: Some(proxy.proxy_url.clone()),
            no_proxy: Some("127.0.0.1".to_owned()),
            ..TransportSettings::default()
        };
        let expected = digest(ARCHIVE);
        download_fixture("http://origin.invalid/start", &destination, &settings, Some(&expected))
            .expect("redirect target matching NO_PROXY must bypass the configured proxy");
        origin.finish();
        proxy.finish();
        assert_eq!(proxy.requests().len(), 1);
        assert_eq!(origin.requests().len(), 1);
        assert_eq!(fs::read(destination).unwrap(), ARCHIVE);
    }

    #[test]
    fn verified_download_no_proxy_matches_domain_suffix_and_optional_port() {
        let target = Url::parse("https://assets.example.com:8443/runtime").unwrap();
        assert!(no_proxy_matches(&target, ".example.com:8443,other.example"));
        assert!(!no_proxy_matches(&target, ".example.com:443"));
        assert!(!no_proxy_matches(&target, "example.net"));
        assert!(no_proxy_matches(&target, "*"));
    }

    #[test]
    fn verified_download_selects_proxy_by_scheme_and_uses_all_proxy_as_fallback() {
        let settings = TransportSettings {
            http_proxy: Some("http://http-proxy.invalid:8080".to_owned()),
            https_proxy: Some("http://https-proxy.invalid:8443".to_owned()),
            all_proxy: Some("http://fallback-proxy.invalid:8888".to_owned()),
            ..TransportSettings::default()
        };
        assert_eq!(
            target_uses_proxy("http://example.test/", &settings)
                .unwrap()
                .as_deref(),
            settings.http_proxy.as_deref()
        );
        assert_eq!(
            target_uses_proxy("https://example.test/", &settings)
                .unwrap()
                .as_deref(),
            settings.https_proxy.as_deref()
        );
        let fallback = TransportSettings { all_proxy: settings.all_proxy.clone(), ..TransportSettings::default() };
        assert_eq!(target_uses_proxy("https://example.test/", &fallback).unwrap(), settings.all_proxy);
    }

    #[test]
    fn verified_download_adds_file_and_directory_roots_without_replacing_bundled_roots() {
        let directory = TestDirectory::new();
        let trust_directory = directory.path("configured roots");
        fs::create_dir(&trust_directory).expect("test trust directory must be created");
        fs::copy(fixture_path("ca.pem"), trust_directory.join("synthetic-root.pem")).expect("test root must be copied");
        let expected = digest(ARCHIVE);
        let settings = [
            TransportSettings { cert_file: Some(fixture_path("ca.pem")), ..TransportSettings::default() },
            TransportSettings { cert_dir: Some(trust_directory), ..TransportSettings::default() },
        ];
        for settings in settings {
            let mut tls = TlsFixture::start();
            let destination = directory.path("archive.bin");
            let actual = download_fixture(&tls.url, &destination, &settings, Some(&expected))
                .expect("configured additional CA must trust the local TLS fixture");
            tls.finish();
            assert_eq!(actual, expected);
            assert_eq!(fs::read(&destination).unwrap(), ARCHIVE);
            fs::remove_file(destination).expect("each trust path must use a fresh destination");
        }
    }

    #[test]
    fn verified_download_rejects_wrong_configured_root_without_writing_destination() {
        let mut tls = TlsFixture::start();
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let settings = TransportSettings {
            cert_file: Some(fixture_path("wrong-ca.pem")),
            ..TransportSettings::default()
        };
        let error = download_fixture(&tls.url, &destination, &settings, None)
            .expect_err("unrelated root must not trust local server");
        tls.finish();
        assert!(!destination.exists());
        assert!(!error.to_string().contains("wrong-ca.pem"));
    }

    #[test]
    fn verified_download_redacts_unavailable_trust_configuration_and_fails_before_network() {
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let secret_path = directory.path("PRIVATE_CA_PATH_DO_NOT_LOG");
        let settings = TransportSettings { cert_file: Some(secret_path.clone()), ..TransportSettings::default() };
        let error = download_fixture("https://origin.invalid/archive", &destination, &settings, None)
            .expect_err("unavailable configured trust root must fail closed");
        assert!(!destination.exists());
        assert!(!error.to_string().contains(secret_path.to_string_lossy().as_ref()));
        assert!(error.to_string().contains("configured certificate trust store is invalid or unavailable"));
    }

    #[test]
    fn verified_download_redacts_invalid_proxy_configuration() {
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let settings = TransportSettings {
            http_proxy: Some("https://user:PRIVATE_PROXY_PASSWORD@127.0.0.1:8080".to_owned()),
            ..TransportSettings::default()
        };
        let error = download_fixture("http://origin.invalid/archive", &destination, &settings, None)
            .expect_err("unsupported configured proxy protocol must fail closed");
        assert!(!destination.exists());
        assert!(!error.to_string().contains("PRIVATE_PROXY_PASSWORD"));
        assert!(error.to_string().contains("configured proxy settings are invalid"));
    }

    #[test]
    fn verified_download_redacts_proxy_credentials_from_transport_errors() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("local port must be available");
        let address = listener.local_addr().expect("local port must be available");
        drop(listener);
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let settings = TransportSettings {
            http_proxy: Some(format!("http://user:PRIVATE_PROXY_PASSWORD@{address}")),
            ..TransportSettings::default()
        };
        let error = download_fixture(
            "http://origin.invalid/archive",
            &destination,
            &settings,
            None,
        )
        .expect_err("unavailable local proxy must fail");
        assert!(!destination.exists());
        assert!(!error.to_string().contains("PRIVATE_PROXY_PASSWORD"));
    }

    #[test]
    fn verified_download_digest_mismatch_discards_unverified_bytes() {
        let mut origin = HttpFixture::start(ARCHIVE);
        let directory = TestDirectory::new();
        let destination = directory.path("archive.bin");
        let mismatch = "0".repeat(64);
        let error = download_fixture(&origin.url, &destination, &TransportSettings::default(), Some(&mismatch))
            .expect_err("mismatched archive digest must be rejected");
        origin.finish();
        assert_eq!(error.code, SECURITY_POLICY);
        assert!(!destination.exists(), "unverified bytes must not remain in the destination");
        assert_eq!(origin.requests().len(), 1);
    }
}
