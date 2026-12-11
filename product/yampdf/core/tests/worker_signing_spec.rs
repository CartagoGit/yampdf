#![cfg(all(feature = "pdf-signatures", target_os = "linux"))]

//! Worker signing uses test-only synthetic identities and an injected registry.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use lopdf::{dictionary, Document, Object};
use openssl::{
    asn1::Asn1Time,
    bn::BigNum,
    cms::{CMSOptions, CmsContentInfo},
    hash::MessageDigest,
    pkey::{PKey, Private},
    pkcs12::Pkcs12,
    rsa::Rsa,
    x509::{X509NameBuilder, X509},
};
use serde_json::{json, Value};
use std::{
    fs::{self, OpenOptions},
    io::{BufReader, Read, Write},
    os::unix::fs::{OpenOptionsExt, PermissionsExt},
    process::{Child, ChildStdin, Command, Stdio},
    time::{SystemTime, UNIX_EPOCH},
};
use yampdf::{
    pdf::signature_cms_service::verify_detached_cms,
    pdf::signature_service::DetachedPdfSignature,
    transport::{signer_registry_service::{SignerRegistry, SignerRegistryBuilder}, worker_service::handle_with_signers},
    YamPdfError,
};

struct Identity { cert: X509, key: PKey<Private>, pem: Vec<u8>, fingerprint: [u8; 32] }

struct TestSigner { cert: X509, key: PKey<Private> }

impl Identity {
    fn new(serial: u32) -> Self {
        let key = PKey::from_rsa(Rsa::generate(2048).unwrap()).unwrap();
        let mut name = X509NameBuilder::new().unwrap();
        name.append_entry_by_text("CN", &format!("YamPdf worker synthetic {serial}")).unwrap();
        let name = name.build();
        let mut builder = X509::builder().unwrap();
        builder.set_version(2).unwrap();
        builder.set_serial_number(&BigNum::from_u32(serial).unwrap().to_asn1_integer().unwrap()).unwrap();
        builder.set_subject_name(&name).unwrap();
        builder.set_issuer_name(&name).unwrap();
        builder.set_pubkey(&key).unwrap();
        builder.set_not_before(&Asn1Time::days_from_now(0).unwrap()).unwrap();
        builder.set_not_after(&Asn1Time::days_from_now(2).unwrap()).unwrap();
        builder.sign(&key, MessageDigest::sha256()).unwrap();
        let cert = builder.build();
        let pem = cert.to_pem().unwrap();
        let fingerprint = cert.digest(MessageDigest::sha256()).unwrap().as_ref().try_into().unwrap();
        Self { cert, key, pem, fingerprint }
    }

    fn register(&self, registry: &mut SignerRegistryBuilder, alias: &str) {
        registry.register(
            alias,
            self.fingerprint,
            vec![self.pem.clone()],
            16 * 1024,
            TestSigner { cert: self.cert.clone(), key: self.key.clone() },
        ).unwrap();
    }
}

impl yampdf::pdf_signer::ExternalCmsSigner for TestSigner {
    fn sign_detached(&mut self, bytes: &[u8]) -> Result<Vec<u8>, YamPdfError> {
        CmsContentInfo::sign(
            Some(&self.cert), Some(&self.key), None, Some(bytes),
            CMSOptions::BINARY | CMSOptions::DETACHED,
        ).map_err(|_| YamPdfError::new("IO_ERROR", "testSigner", "synthetic CMS signing failed"))?
            .to_der().map_err(|_| YamPdfError::new("IO_ERROR", "testSigner", "synthetic CMS encoding failed"))
    }
}

fn unsigned_pdf() -> Vec<u8> {
    let mut doc = Document::with_version("1.7");
    let pages = doc.new_object_id();
    let page = doc.new_object_id();
    let catalog = doc.new_object_id();
    doc.objects.insert(page, dictionary! {
        "Type" => "Page", "Parent" => pages,
        "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
        "Resources" => dictionary! {},
    }.into());
    doc.objects.insert(pages, dictionary! { "Type" => "Pages", "Kids" => vec![Object::Reference(page)], "Count" => 1 }.into());
    doc.objects.insert(catalog, dictionary! { "Type" => "Catalog", "Pages" => pages }.into());
    doc.trailer.set("Root", catalog);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

fn pdf_payload(frame: &[u8]) -> Vec<u8> {
    let header_len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
    let header: Value = serde_json::from_slice(&frame[4..4 + header_len]).unwrap();
    assert_eq!(header["ok"], true);
    assert_eq!(header["kind"], "pdf");
    let payload = &frame[4 + header_len..];
    assert_eq!(header["payloadLength"].as_u64().unwrap() as usize, payload.len());
    payload.to_vec()
}

fn json_payload(frame: &[u8]) -> Value {
    let header_len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
    let header: Value = serde_json::from_slice(&frame[4..4 + header_len]).unwrap();
    assert_eq!(header["ok"], true);
    let start = 4 + header_len;
    serde_json::from_slice(&frame[start..start + header["payloadLength"].as_u64().unwrap() as usize]).unwrap()
}

fn signer_fingerprints(pdf: &[u8], roots: &[Vec<u8>]) -> Vec<[u8; 32]> {
    let doc = Document::load_mem(pdf).unwrap();
    let acroform = doc.catalog().unwrap().get_deref(b"AcroForm", &doc).unwrap().as_dict().unwrap();
    let fields = acroform.get_deref(b"Fields", &doc).unwrap().as_array().unwrap();
    fields.iter().filter_map(|field| {
        let (_, field) = doc.dereference(field).unwrap();
        let signature_id = field.as_dict().unwrap().get(b"V").ok()?.as_reference().ok()?;
        let extracted = DetachedPdfSignature::from_document(pdf, &doc, signature_id).unwrap();
        let anchors: Vec<&[u8]> = roots.iter().map(Vec::as_slice).collect();
        let verified = verify_detached_cms(&extracted, &anchors).unwrap();
        assert!(verified.cryptographically_valid);
        assert_eq!(verified.trusted_chain, Some(true));
        Some(verified.signer_certificate_fingerprints[0])
    }).collect()
}

fn private_file(path: &std::path::Path, bytes: &[u8]) {
    let mut file = OpenOptions::new().write(true).create_new(true).mode(0o600).open(path).unwrap();
    file.write_all(bytes).unwrap();
    file.sync_all().unwrap();
}

fn temp_config_dir(label: &str) -> std::path::PathBuf {
    let nonce = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
    let path = std::env::temp_dir().join(format!("yampdf-signer-{label}-{}-{nonce}", std::process::id()));
    fs::create_dir(&path).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(0o700)).unwrap();
    path
}

fn write_signer_config(dir: &std::path::Path, operator: &Identity, product: &Identity, passphrase: &str) -> std::path::PathBuf {
    let mut entries = Vec::new();
    for (alias, identity) in [("operator", operator), ("yampdf-product", product)] {
        let p12_path = dir.join(format!("{alias}.p12"));
        let pass_path = dir.join(format!("{alias}.pass"));
        let p12 = Pkcs12::builder().name(alias).pkey(&identity.key).cert(&identity.cert)
            .build2(passphrase).unwrap().to_der().unwrap();
        private_file(&p12_path, &p12);
        private_file(&pass_path, passphrase.as_bytes());
        entries.push(json!({
            "alias": alias,
            "pkcs12Path": p12_path.file_name().unwrap().to_string_lossy(),
            "passphrasePath": pass_path.file_name().unwrap().to_string_lossy(),
            "fingerprintSha256": identity.fingerprint.iter().map(|byte| format!("{byte:02x}")).collect::<String>(),
            "trustAnchorPemPaths": [format!("{alias}.pem")],
            "reservedCmsBytes": 16384,
        }));
        private_file(&dir.join(format!("{alias}.pem")), &identity.pem);
    }
    let config = dir.join("signers.json");
    private_file(&config, &json!({"version": 1, "signers": entries}).to_string().into_bytes());
    config
}

fn launch_worker(config: Option<&std::path::Path>) -> (Child, ChildStdin, BufReader<std::process::ChildStdout>) {
    let mut command = Command::new(env!("CARGO_BIN_EXE_yampdf-worker"));
    command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    if let Some(config) = config { command.env("YAMPDF_SIGNER_CONFIG", config); }
    else { command.env_remove("YAMPDF_SIGNER_CONFIG"); }
    let mut child = command.spawn().unwrap();
    let stdin = child.stdin.take().unwrap();
    let stdout = BufReader::new(child.stdout.take().unwrap());
    (child, stdin, stdout)
}

fn worker_request(stdin: &mut ChildStdin, stdout: &mut BufReader<std::process::ChildStdout>, job: &Value) -> (Value, Vec<u8>) {
    writeln!(stdin, "{job}").unwrap();
    stdin.flush().unwrap();
    let mut len = [0; 4];
    stdout.read_exact(&mut len).unwrap();
    let mut header_bytes = vec![0; u32::from_be_bytes(len) as usize];
    stdout.read_exact(&mut header_bytes).unwrap();
    let header: Value = serde_json::from_slice(&header_bytes).unwrap();
    let mut payload = vec![0; header["payloadLength"].as_u64().unwrap_or(0) as usize];
    stdout.read_exact(&mut payload).unwrap();
    (header, payload)
}

fn worker_stderr(mut child: Child, stdin: ChildStdin, stdout: BufReader<std::process::ChildStdout>) -> String {
    drop(stdin);
    drop(stdout);
    let mut stderr = String::new();
    child.stderr.take().unwrap().read_to_string(&mut stderr).unwrap();
    assert!(child.wait().unwrap().success());
    stderr
}

#[test]
fn launched_worker_loads_owner_only_config_and_performs_certification_then_distinct_approval() {
    let operator = Identity::new(4201);
    let product = Identity::new(4202);
    let dir = temp_config_dir("configured");
    let config = write_signer_config(&dir, &operator, &product, "synthetic-passphrase-4201");
    let (child, mut stdin, mut stdout) = launch_worker(Some(&config));
    let (header, capabilities) = worker_request(&mut stdin, &mut stdout, &json!({"contractVersion":0,"operation":"capabilities"}));
    assert_eq!(header["ok"], true);
    let capability: Value = serde_json::from_slice(&capabilities).unwrap();
    let sign = capability["operations"].as_array().unwrap().iter().find(|op| op["id"] == "signPdf").unwrap();
    assert_eq!(sign["available"], true);
    assert_eq!(sign["requiredFeature"], "pdf-signatures");

    let source = unsigned_pdf();
    let (header, certification) = worker_request(&mut stdin, &mut stdout, &json!({
        "contractVersion":0,"operation":"signPdf","signatureKind":"certification",
        "signerAlias":"operator","bytesBase64":STANDARD.encode(&source),
    }));
    assert_eq!(header["ok"], true);
    assert!(certification.starts_with(&source));
    assert_eq!(signer_fingerprints(&certification, &[operator.pem.clone()]), vec![operator.fingerprint]);

    let (header, approval) = worker_request(&mut stdin, &mut stdout, &json!({
        "contractVersion":0,"operation":"signPdf","signatureKind":"approval",
        "signerAlias":"yampdf-product","certifierAlias":"operator",
        "bytesBase64":STANDARD.encode(&certification),
    }));
    assert_eq!(header["ok"], true);
    assert!(approval.starts_with(&certification));
    assert_eq!(
        signer_fingerprints(&approval, &[operator.pem.clone(), product.pem.clone()]),
        vec![operator.fingerprint, product.fingerprint],
    );
    let stderr = worker_stderr(child, stdin, stdout);
    assert!(!stderr.contains("synthetic-passphrase-4201"));
    assert!(!stderr.contains(config.to_string_lossy().as_ref()));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn launched_worker_fails_closed_for_absent_bad_or_symlink_configuration() {
    let identity = Identity::new(4211);
    let dir = temp_config_dir("invalid");
    let config = write_signer_config(&dir, &identity, &identity, "synthetic-passphrase-4211");

    for path in [None, Some(config.as_path())] {
        if let Some(config) = path {
            // Replace one protected input with an owner-only file containing a wrong password.
            private_file(&dir.join("bad-pass"), b"wrong-synthetic-passphrase");
            let original = fs::read(config).unwrap();
            let mut value: Value = serde_json::from_slice(&original).unwrap();
            value["signers"][0]["passphrasePath"] = json!("bad-pass");
            let bad_config = dir.join("bad.json");
            private_file(&bad_config, value.to_string().as_bytes());
            let (child, mut stdin, mut stdout) = launch_worker(Some(&bad_config));
            let (header, payload) = worker_request(&mut stdin, &mut stdout, &json!({"contractVersion":0,"operation":"capabilities"}));
            assert_eq!(header["ok"], true);
            let caps: Value = serde_json::from_slice(&payload).unwrap();
            let sign = caps["operations"].as_array().unwrap().iter().find(|op| op["id"] == "signPdf").unwrap();
            assert_eq!(sign["available"], false);
            let (refusal, _) = worker_request(&mut stdin, &mut stdout, &json!({
                "contractVersion":0,"operation":"signPdf","signatureKind":"certification",
                "signerAlias":"operator","bytesBase64":STANDARD.encode(unsigned_pdf()),
            }));
            assert_eq!(refusal["code"], "UNSUPPORTED_CAPABILITY");
            let stderr = worker_stderr(child, stdin, stdout);
            assert!(stderr.contains("signing disabled"));
            assert!(!stderr.contains("wrong-synthetic-passphrase"));
            assert!(!stderr.contains(bad_config.to_string_lossy().as_ref()));
        } else {
            let (child, mut stdin, mut stdout) = launch_worker(None);
            let (header, payload) = worker_request(&mut stdin, &mut stdout, &json!({"contractVersion":0,"operation":"capabilities"}));
            assert_eq!(header["ok"], true);
            let caps: Value = serde_json::from_slice(&payload).unwrap();
            let sign = caps["operations"].as_array().unwrap().iter().find(|op| op["id"] == "signPdf").unwrap();
            assert_eq!(sign["available"], false);
            assert!(worker_stderr(child, stdin, stdout).is_empty());
        }
    }

    let link = dir.join("symlink.json");
    std::os::unix::fs::symlink(&config, &link).unwrap();
    let (child, mut stdin, mut stdout) = launch_worker(Some(&link));
    let (_, payload) = worker_request(&mut stdin, &mut stdout, &json!({"contractVersion":0,"operation":"capabilities"}));
    let caps: Value = serde_json::from_slice(&payload).unwrap();
    let sign = caps["operations"].as_array().unwrap().iter().find(|op| op["id"] == "signPdf").unwrap();
    assert_eq!(sign["available"], false);
    let stderr = worker_stderr(child, stdin, stdout);
    assert!(!stderr.contains(link.to_string_lossy().as_ref()));

    let insecure = dir.join("insecure.json");
    fs::copy(&config, &insecure).unwrap();
    fs::set_permissions(&insecure, fs::Permissions::from_mode(0o644)).unwrap();
    let (child, mut stdin, mut stdout) = launch_worker(Some(&insecure));
    let (_, payload) = worker_request(&mut stdin, &mut stdout, &json!({"contractVersion":0,"operation":"capabilities"}));
    let caps: Value = serde_json::from_slice(&payload).unwrap();
    let sign = caps["operations"].as_array().unwrap().iter().find(|op| op["id"] == "signPdf").unwrap();
    assert_eq!(sign["available"], false);
    let stderr = worker_stderr(child, stdin, stdout);
    assert!(!stderr.contains(insecure.to_string_lossy().as_ref()));

    let oversized = dir.join("oversized.json");
    private_file(&oversized, &vec![b' '; 65537]);
    let (child, mut stdin, mut stdout) = launch_worker(Some(&oversized));
    let (_, payload) = worker_request(&mut stdin, &mut stdout, &json!({"contractVersion":0,"operation":"capabilities"}));
    let caps: Value = serde_json::from_slice(&payload).unwrap();
    let sign = caps["operations"].as_array().unwrap().iter().find(|op| op["id"] == "signPdf").unwrap();
    assert_eq!(sign["available"], false);
    let stderr = worker_stderr(child, stdin, stdout);
    assert!(!stderr.contains(oversized.to_string_lossy().as_ref()));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn worker_certifies_then_adds_distinct_configured_approval_without_transporting_keys() {
    let operator = Identity::new(4101);
    let product = Identity::new(4102);
    let mut builder = SignerRegistryBuilder::new();
    operator.register(&mut builder, "operator");
    product.register(&mut builder, "yampdf-product");
    let registry = builder.build();

    let capabilities = json_payload(&handle_with_signers(
        r#"{"contractVersion":0,"operation":"capabilities"}"#, None, &registry,
    ));
    let signing = capabilities["operations"].as_array().unwrap().iter()
        .find(|operation| operation["id"] == "signPdf").unwrap();
    assert_eq!(signing["available"], true);
    assert_eq!(signing["requiredFeature"], "pdf-signatures");

    let source = unsigned_pdf();
    let target = std::env::temp_dir().join(format!("yampdf-worker-sign-{}.pdf", std::process::id()));
    let certification = pdf_payload(&handle_with_signers(&json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "certification",
        "signerAlias": "operator", "bytesBase64": STANDARD.encode(&source),
        "outputPath": target.to_string_lossy(),
    }).to_string(), None, &registry));
    assert!(certification.starts_with(&source));
    assert_eq!(std::fs::read(&target).unwrap(), certification);
    assert_eq!(signer_fingerprints(&certification, &[operator.pem.clone()]), vec![operator.fingerprint]);

    let approval = pdf_payload(&handle_with_signers(&json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "approval",
        "signerAlias": "yampdf-product", "certifierAlias": "operator",
        "bytesBase64": STANDARD.encode(&certification),
    }).to_string(), None, &registry));
    assert!(approval.starts_with(&certification));
    assert_eq!(
        signer_fingerprints(&approval, &[operator.pem.clone(), product.pem.clone()]),
        vec![operator.fingerprint, product.fingerprint],
    );
    std::fs::remove_file(target).unwrap();
}

#[test]
fn default_registry_is_unavailable_and_payload_cannot_configure_keys_or_commands() {
    let empty = SignerRegistry::empty();
    let capabilities = json_payload(&handle_with_signers(
        r#"{"contractVersion":0,"operation":"capabilities"}"#, None, &empty,
    ));
    let signing = capabilities["operations"].as_array().unwrap().iter()
        .find(|operation| operation["id"] == "signPdf").unwrap();
    assert_eq!(signing["available"], false);
    let refusal = handle_with_signers(&json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "certification",
        "signerAlias": "missing", "inputs": ["unused.pdf"],
    }).to_string(), None, &empty);
    let header_len = u32::from_be_bytes(refusal[..4].try_into().unwrap()) as usize;
    let header: Value = serde_json::from_slice(&refusal[4..4 + header_len]).unwrap();
    assert_eq!(header["code"], "UNSUPPORTED_CAPABILITY");

    let identity = Identity::new(4103);
    let mut builder = SignerRegistryBuilder::new();
    identity.register(&mut builder, "operator");
    let configured = builder.build();
    let unauthorized = handle_with_signers(&json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "certification",
        "signerAlias": "unknown", "inputs": ["unused.pdf"],
    }).to_string(), None, &configured);
    let header_len = u32::from_be_bytes(unauthorized[..4].try_into().unwrap()) as usize;
    let header: Value = serde_json::from_slice(&unauthorized[4..4 + header_len]).unwrap();
    assert_eq!(header["code"], "SECURITY_POLICY");

    for field in ["privateKeyPem", "signerConfigPath", "command", "trustedRootsPem"] {
        let mut job = json!({
            "contractVersion": 0, "operation": "signPdf", "signatureKind": "certification",
            "signerAlias": "operator", "inputs": ["unused.pdf"],
        });
        job.as_object_mut().unwrap().insert(field.to_string(), Value::String("not-a-secret".to_string()));
        let forbidden = handle_with_signers(&job.to_string(), None, &configured);
        let header_len = u32::from_be_bytes(forbidden[..4].try_into().unwrap()) as usize;
        let header: Value = serde_json::from_slice(&forbidden[4..4 + header_len]).unwrap();
        assert_eq!(header["code"], "INVALID_INPUT");
        assert_eq!(header["message"], "signPdf contains unsupported fields");
    }
}

#[test]
fn signing_limits_are_read_from_the_embedded_contract_schema() {
    let schema: Value = serde_json::from_str(include_str!("../contract/job.schema.json")).unwrap();
    assert_eq!(schema["x-yampdf-signing-limits"]["pdfBytes"], 268435456);
    assert_eq!(schema["x-yampdf-signing-limits"]["pathBytes"], 4096);
    assert_eq!(schema["x-yampdf-signing-limits"]["signerAliasBytes"], 64);
    assert_eq!(schema["x-yampdf-signing-limits"]["trustAnchors"], 16);
}
