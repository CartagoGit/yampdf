#![cfg(all(feature = "pdf-signatures", target_os = "linux"))]

//! Worker signing uses test-only synthetic identities and an injected registry.

#[path = "support/bulk_pdf_fixture_helper.rs"]
mod bulk_pdf_fixture_helper;
#[path = "support/bulk_pdf_form_fixture_helper.rs"]
mod bulk_pdf_form_fixture_helper;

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
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    time::{Instant, SystemTime, UNIX_EPOCH},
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
    assert_eq!(header["ok"], true, "{header}");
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
    let worker = std::env::var_os("YAMPDF_SIGNING_TEST_WORKER")
        .unwrap_or_else(|| env!("CARGO_BIN_EXE_yampdf-worker").into());
    let mut command = Command::new(worker);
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


struct OwnedTestDirectory(PathBuf);

impl Drop for OwnedTestDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn owned_test_directory(label: &str) -> OwnedTestDirectory {
    let nonce = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
    let path = std::env::temp_dir().join(format!("yampdf-signing-stack-{label}-{}-{nonce:x}", std::process::id()));
    fs::create_dir(&path).unwrap();
    OwnedTestDirectory(path)
}

#[test]
fn merged_text_fields_and_links_survive_certification_and_approval() {
    use bulk_pdf_form_fixture_helper::{Form, fixture};

    let scratch = owned_test_directory("editable");
    let inputs = [scratch.0.join("split.pdf"), scratch.0.join("plain.pdf"), scratch.0.join("combined.pdf")];
    fixture(Form::Split, 180, "first").save(&inputs[0]).unwrap();
    fixture(Form::None, 230, "plain").save(&inputs[1]).unwrap();
    fixture(Form::Combined, 260, "second").save(&inputs[2]).unwrap();
    let merged = scratch.0.join("merged.pdf");

    let operator = Identity::new(4301);
    let product = Identity::new(4302);
    let mut builder = SignerRegistryBuilder::new();
    operator.register(&mut builder, "operator");
    product.register(&mut builder, "yampdf-product");
    let registry = builder.build();
    let request = |job: Value| handle_with_signers(&job.to_string(), None, &registry);

    json_payload(&request(json!({
        "contractVersion": 0, "operation": "mergeFiles", "filePaths": inputs,
        "outputPath": merged, "overwrite": false,
    })));
    let source = fs::read(&merged).unwrap();
    let original = Document::load_mem(&source).unwrap();
    let fields = |doc: &Document| {
        let form = doc.catalog().unwrap().get_deref(b"AcroForm", doc).unwrap().as_dict().unwrap();
        form.get_deref(b"Fields", doc).unwrap().as_array().unwrap().clone()
    };
    let original_fields = fields(&original);
    assert_eq!(original_fields.len(), 2);
    let assert_preserved = |signed: &[u8]| {
        let doc = Document::load_mem(signed).unwrap();
        let signed_fields = fields(&doc);
        assert_eq!(signed_fields.len(), original_fields.len() + 2);
        for field in &original_fields {
            assert!(signed_fields.contains(field), "original text field is no longer registered");
            let id = field.as_reference().unwrap();
            assert_eq!(doc.get_object(id).unwrap(), original.get_object(id).unwrap());
        }
        let pages = original.get_pages();
        assert_eq!(pages.len(), 3);
        assert_eq!(doc.get_pages(), pages);
        for (page_number, page_id) in &pages {
            let page = original.get_object(*page_id).unwrap().as_dict().unwrap();
            assert_eq!(doc.get_object(*page_id).unwrap().as_dict().unwrap(), page);
            if *page_number == 2 {
                assert!(!page.has(b"Annots"), "plain fixture page gained annotations");
                continue;
            }
            let mut has_appearance = false;
            let mut has_direct_link = false;
            for annotation in page.get(b"Annots").unwrap().as_array().unwrap() {
                let id = annotation.as_reference().unwrap();
                let before = original.get_object(id).unwrap().as_dict().unwrap();
                assert_eq!(doc.get_object(id).unwrap().as_dict().unwrap(), before);
                if let Ok(appearance) = before.get_deref(b"AP", &original) {
                    let stream_id = appearance.as_dict().unwrap().get(b"N").unwrap().as_reference().unwrap();
                    assert_eq!(doc.get_object(stream_id).unwrap(), original.get_object(stream_id).unwrap());
                    has_appearance = true;
                }
                has_direct_link |= before.has(b"Dest");
            }
            assert!(has_appearance && has_direct_link, "fixture lacks appearance or direct link");
        }
    };

    let certification = pdf_payload(&request(json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "certification",
        "signerAlias": "operator", "bytesBase64": STANDARD.encode(&source),
    })));
    assert!(certification.starts_with(&source));
    assert_preserved(&certification);
    assert_eq!(signer_fingerprints(&certification, &[operator.pem.clone()]), vec![operator.fingerprint]);

    let approval = pdf_payload(&request(json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "approval",
        "signerAlias": "yampdf-product", "certifierAlias": "operator",
        "bytesBase64": STANDARD.encode(&certification),
    })));
    assert!(approval.starts_with(&certification));
    assert_preserved(&approval);
    assert_eq!(
        signer_fingerprints(&approval, &[operator.pem.clone(), product.pem.clone()]),
        vec![operator.fingerprint, product.fingerprint],
    );
}

#[test]
fn signing_refuses_incompatible_forms_and_authorizations_without_publishing() {
    use bulk_pdf_form_fixture_helper::{FIELD, Form, SOURCE_FORM, fixture};
    use std::{cell::Cell, rc::Rc};

    struct RefusalSigner(Rc<Cell<usize>>);

    impl yampdf::pdf_signer::ExternalCmsSigner for RefusalSigner {
        fn sign_detached(&mut self, _: &[u8]) -> Result<Vec<u8>, YamPdfError> {
            self.0.set(self.0.get() + 1);
            Err(YamPdfError::new("IO_ERROR", "testSigner", "unexpected signing callback"))
        }
    }

    let scratch = owned_test_directory("refusals");
    let operator = Identity::new(4401);
    let product = Identity::new(4402);
    let mut setup = SignerRegistryBuilder::new();
    operator.register(&mut setup, "operator");
    let certified = pdf_payload(&handle_with_signers(&json!({
        "contractVersion": 0, "operation": "signPdf", "signatureKind": "certification",
        "signerAlias": "operator", "bytesBase64": STANDARD.encode(unsigned_pdf()),
    }).to_string(), None, &setup.build()));

    let calls = Rc::new(Cell::new(0));
    let mut builder = SignerRegistryBuilder::new();
    for (alias, identity) in [("operator", &operator), ("yampdf-product", &product)] {
        builder.register(alias, identity.fingerprint, vec![identity.pem.clone()], 16 * 1024,
            RefusalSigner(Rc::clone(&calls))).unwrap();
    }
    let registry = builder.build();

    let refuse = |name: &str, pdf: &[u8], kind: &str, signer: &str, certifier: Option<&str>,
                  code: &str, detail: &str| {
        let output = scratch.0.join(format!("{name}.pdf"));
        let mut job = json!({
            "contractVersion": 0, "operation": "signPdf", "signatureKind": kind,
            "signerAlias": signer, "bytesBase64": STANDARD.encode(pdf), "outputPath": output,
        });
        if let Some(alias) = certifier {
            job["certifierAlias"] = json!(alias);
        }
        let frame = handle_with_signers(&job.to_string(), None, &registry);
        let len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
        let header: Value = serde_json::from_slice(&frame[4..4 + len]).unwrap();
        assert_eq!(calls.get(), 0, "{name} contacted a signer");
        assert!(!output.exists(), "{name} published a PDF");
        assert_eq!(frame.len(), 4 + len, "{name} returned a partial payload");
        assert_eq!(header["operation"], "signPdf", "{name}: {header}");
        assert_eq!(header["code"], code, "{name}: {header}");
        assert!(header["message"].as_str().unwrap().contains(detail), "{name}: {header}");
    };

    let certify = |name: &str, mut doc: Document, code: &str, detail: &str| {
        let mut bytes = Vec::new();
        doc.save_to(&mut bytes).unwrap();
        refuse(name, &bytes, "certification", "operator", None, code, detail);
    };

    let editable = fixture(Form::Split, 180, "text");
    let mut reserved = editable.clone();
    reserved.get_object_mut(FIELD).unwrap().as_dict_mut().unwrap()
        .set("T", Object::string_literal("YamPdfCertification"));
    certify("reserved-certification", reserved, "SECURITY_POLICY", "reserved signature field name");

    let mut reserved_utf16 = editable.clone();
    let approval_name = [0xfe, 0xff].into_iter()
        .chain("YamPdfApproval".encode_utf16().flat_map(u16::to_be_bytes)).collect::<Vec<_>>();
    reserved_utf16.get_object_mut(FIELD).unwrap().as_dict_mut().unwrap()
        .set("T", Object::String(approval_name, lopdf::StringFormat::Hexadecimal));
    certify("reserved-approval-utf16", reserved_utf16, "SECURITY_POLICY", "reserved signature field name");

    let mut dynamic = editable.clone();
    dynamic.get_object_mut(SOURCE_FORM).unwrap().as_dict_mut().unwrap()
        .set("XFA", Object::string_literal("fixture"));
    certify("xfa", dynamic, "SECURITY_POLICY", "unsupported AcroForm settings");

    let mut malformed = editable;
    malformed.get_object_mut(SOURCE_FORM).unwrap().as_dict_mut().unwrap()
        .set("Fields", Object::Boolean(false));
    certify("malformed", malformed, "PDF_INVALID", "invalid AcroForm Fields array");

    refuse("recertification", &certified, "certification", "operator", None,
        "SECURITY_POLICY", "existing permissions");
    refuse("wrong-certifier", &certified, "approval", "operator", Some("yampdf-product"),
        "SECURITY_POLICY", "certification signer does not match");
}

fn worker_peak_rss_kib(pid: u32) -> Option<u64> {
    let status = fs::read_to_string(format!("/proc/{pid}/status")).ok()?;
    status.lines().find(|line| line.starts_with("VmHWM:"))?.split_whitespace().nth(1)?.parse().ok()
}

fn assert_exact_prefix(prefix_path: &Path, full_path: &Path) {
    let prefix_size = fs::metadata(prefix_path).unwrap().len();
    assert!(fs::metadata(full_path).unwrap().len() >= prefix_size);
    let mut prefix = fs::File::open(prefix_path).unwrap();
    let mut full = fs::File::open(full_path).unwrap();
    let mut old = vec![0_u8; 1024 * 1024];
    let mut new = vec![0_u8; 1024 * 1024];
    let mut remaining = prefix_size;
    while remaining > 0 {
        let size = usize::try_from(remaining.min(old.len() as u64)).unwrap();
        prefix.read_exact(&mut old[..size]).unwrap();
        full.read_exact(&mut new[..size]).unwrap();
        assert_eq!(&old[..size], &new[..size], "incremental signing changed an earlier byte");
        remaining -= size as u64;
    }
}

fn signing_qpdf(path: &Path, args: &[&str]) -> std::process::Output {
    let directory = path.parent().unwrap();
    let filename = path.file_name().unwrap().to_string_lossy();
    let mount = format!("{}:/proof:ro", directory.display());
    Command::new("docker").args([
        "run", "--rm", "--network", "none", "-v", &mount, "-w", "/proof",
        "yampdf-toolbox", "qpdf",
    ]).args(args).arg(filename.as_ref()).output().expect("run qpdf in the existing toolbox")
}

fn assert_signed_file(header: &Value, bytes: &[u8], path: &Path) {
    assert_eq!(header["ok"], true);
    assert_eq!(header["kind"], "pdf");
    assert_eq!(header["payloadLength"].as_u64().unwrap() as usize, bytes.len());
    assert_eq!(bytes.len() as u64, fs::metadata(path).unwrap().len());
}

#[cfg(target_os = "linux")]
fn measure_signing_request(config: Option<&Path>, job: Value) -> (Value, Vec<u8>, Value) {
    let (child, mut stdin, mut stdout) = launch_worker(config);
    let started = Instant::now();
    let (header, bytes) = worker_request(&mut stdin, &mut stdout, &job);
    let elapsed_ms = started.elapsed().as_millis();
    let peak_rss_kib = worker_peak_rss_kib(child.id()).expect("Linux worker peak RSS");
    assert!(worker_stderr(child, stdin, stdout).is_empty());
    (header, bytes, json!({ "elapsedMs": elapsed_ms, "workerPeakRssKiB": peak_rss_kib }))
}

#[cfg(target_os = "linux")]
#[test]
#[ignore = "opt-in signing profile for a retained, independently checked editable file merge"]
fn profile_signing_retained_editable_merge() {
    let source = PathBuf::from(
        std::env::var_os("YAMPDF_SIGNING_TEST_EDITABLE_MERGE")
            .expect("set to a retained editable PDF from the native file-merge stress runner"),
    );
    let expected_pages: u64 = std::env::var("YAMPDF_SIGNING_TEST_EDITABLE_PAGES")
        .expect("set to the page count of the retained merge")
        .parse()
        .unwrap();
    let worker_path = PathBuf::from(
        std::env::var_os("YAMPDF_SIGNING_TEST_WORKER")
            .expect("set to the release-profile optional signing worker"),
    );
    assert!(worker_path.is_file());

    let source_bytes = fs::metadata(&source).unwrap().len();
    let source_pages = signing_qpdf(&source, &["--show-npages"]);
    assert!(source_pages.status.success());
    assert_eq!(String::from_utf8_lossy(&source_pages.stdout).trim(), expected_pages.to_string());
    let scratch = owned_test_directory("editable-signing-profile");
    let certified = scratch.0.join("certified.pdf");
    let approved = scratch.0.join("approved.pdf");
    let signer_directory = OwnedTestDirectory(temp_config_dir("editable-signing-profile"));
    let operator = Identity::new(7403);
    let product = Identity::new(7404);
    let config = write_signer_config(
        &signer_directory.0,
        &operator,
        &product,
        "synthetic-passphrase-editable-profile",
    );

    let sign_to = |input: &Path, output: &Path, kind, signer, certifier: Option<&str>| {
        let mut job = json!({
            "contractVersion": 0, "operation": "signPdf", "signatureKind": kind,
            "signerAlias": signer, "inputs": [input], "outputPath": output, "overwrite": false,
        });
        if let Some(certifier) = certifier {
            job["certifierAlias"] = json!(certifier);
        }
        let (header, bytes, measured) = measure_signing_request(Some(&config), job);
        assert_eq!(header["ok"], true, "{header}");
        assert_signed_file(&header, &bytes, output);
        assert_exact_prefix(input, output);
        measured
    };
    let certification = sign_to(&source, &certified, "certification", "operator", None);
    let approval = sign_to(&certified, &approved, "approval", "yampdf-product", Some("operator"));
    let roots = [&operator.pem, &product.pem].map(|pem| std::str::from_utf8(pem).unwrap());
    let (header, payload, verification) = measure_signing_request(None, json!({
        "contractVersion": 0, "operation": "verifySignatures", "inputs": [&approved],
        "trustedRootsPem": roots,
    }));
    assert_eq!(header["ok"], true, "{header}");
    let result: Value = serde_json::from_slice(&payload).unwrap();
    let signatures = result["signatures"].as_array().unwrap();
    assert_eq!(signatures.len(), 2);
    for (signature, (identity, current)) in signatures.iter().zip([(&operator, false), (&product, true)]) {
        let fingerprint = identity.fingerprint.iter().map(|byte| format!("{byte:02x}")).collect::<String>();
        assert_eq!(signature["cryptographicallyValid"], true);
        assert_eq!(signature["trustedChain"], true);
        assert_eq!(signature["coversCurrentRevision"], current);
        assert_eq!(signature["signerCertificateFingerprintsSha256"], json!([fingerprint]));
    }
    let final_pages = signing_qpdf(&approved, &["--show-npages"]);
    assert!(final_pages.status.success());
    assert_eq!(String::from_utf8_lossy(&final_pages.stdout).trim(), expected_pages.to_string());
    eprintln!("editable_signing_profile={}", json!({
        "worker": worker_path, "pages": expected_pages, "mergedBytes": source_bytes,
        "certifiedBytes": fs::metadata(certified).unwrap().len(),
        "approvedBytes": fs::metadata(approved).unwrap().len(),
        "certification": certification, "approval": approval, "verification": verification,
    }));
}

#[test]
#[ignore = "opt-in 160,000-file merge and optional archive signing proof; substantial I/O and memory"]
fn extracted_signing_archive_worker_handles_160000_regular_pdfs() {
    const COUNT: usize = 160_000;
    let worker_path = PathBuf::from(std::env::var("YAMPDF_SIGNING_TEST_WORKER").expect("set to the extracted slim-signing archive worker"));
    assert!(worker_path.is_file());

    let files_dir = owned_test_directory("bulk-files");
    let inputs_dir = files_dir.0.join("inputs");
    fs::create_dir(&inputs_dir).unwrap();
    let merged_path = files_dir.0.join("merged.pdf");
    let certified_path = files_dir.0.join("certified.pdf");
    let approved_path = files_dir.0.join("approved.pdf");

    let started = Instant::now();
    let generation_started = Instant::now();
    let mut input_bytes = 0_u64;
    let mut paths = Vec::with_capacity(COUNT);
    for index in 0..COUNT {
        let path = inputs_dir.join(format!("{index:06}.pdf"));
        let bytes = bulk_pdf_fixture_helper::fixture(index);
        input_bytes += bytes.len() as u64;
        fs::write(&path, bytes).unwrap();
        paths.push(path.to_string_lossy().into_owned());
    }
    let generation_ms = generation_started.elapsed().as_millis();

    let signer_directory = OwnedTestDirectory(temp_config_dir("optional-stack"));
    let operator = Identity::new(7401);
    let product = Identity::new(7402);
    let passphrase = "synthetic-passphrase-optional-stack";
    let signer_config = write_signer_config(&signer_directory.0, &operator, &product, passphrase);
    let merge_job = json!({
        "contractVersion": 0,
        "operation": "mergeFiles",
        "filePaths": paths,
        "outputPath": merged_path.to_string_lossy(),
        "overwrite": false,
    });
    let merge_request_bytes = serde_json::to_vec(&merge_job).unwrap().len();

    let (child, mut stdin, mut stdout) = launch_worker(Some(&signer_config));
    let worker_pid = child.id();
    let merge_started = Instant::now();
    let (merge_header, merge_payload) = worker_request(&mut stdin, &mut stdout, &merge_job);
    let merge_ms = merge_started.elapsed().as_millis();
    assert_eq!(merge_header["ok"], true);
    let merge_result: Value = serde_json::from_slice(&merge_payload).unwrap();
    assert_eq!(merge_result["path"], merged_path.to_string_lossy().as_ref());
    let merged_bytes = fs::metadata(&merged_path).unwrap().len();
    let merge_worker_hwm_kib = worker_peak_rss_kib(worker_pid);

    let inspect_started = Instant::now();
    let (inspect_header, inspect_payload) = worker_request(&mut stdin, &mut stdout, &json!({
        "contractVersion": 0, "operation": "inspect", "inputs": [merged_path.to_string_lossy()],
    }));
    let inspect_ms = inspect_started.elapsed().as_millis();
    assert_eq!(inspect_header["ok"], true);
    let inspection: Value = serde_json::from_slice(&inspect_payload).unwrap();
    assert_eq!(inspection["pages"].as_u64(), Some(COUNT as u64));
    let boxes = inspection["boxesMm"].as_array().expect("worker inspection includes every page box");
    assert_eq!(boxes.len(), COUNT);
    for (index, page_box) in boxes.iter().enumerate() {
        let width = (360 + index % 400) as f64 * 25.4 / 72.0;
        let height = (420 + index / 400) as f64 * 25.4 / 72.0;
        assert!((page_box["w"].as_f64().unwrap() - width).abs() < 0.01, "width/order mismatch at {index}");
        assert!((page_box["h"].as_f64().unwrap() - height).abs() < 0.01, "height/order mismatch at {index}");
    }
    let inspect_worker_hwm_kib = worker_peak_rss_kib(worker_pid);

    let certification_started = Instant::now();
    let (certification_header, certification_bytes) = worker_request(&mut stdin, &mut stdout, &json!({
        "contractVersion": 0,
        "operation": "signPdf",
        "signatureKind": "certification",
        "signerAlias": "operator",
        "inputs": [merged_path.to_string_lossy()],
        "outputPath": certified_path.to_string_lossy(),
        "overwrite": false,
    }));
    let certification_ms = certification_started.elapsed().as_millis();
    assert_signed_file(&certification_header, &certification_bytes, &certified_path);
    drop(certification_bytes);
    assert_exact_prefix(&merged_path, &certified_path);
    let certified_bytes = fs::metadata(&certified_path).unwrap().len();
    let certification_worker_hwm_kib = worker_peak_rss_kib(worker_pid);

    let approval_started = Instant::now();
    let (approval_header, approval_bytes) = worker_request(&mut stdin, &mut stdout, &json!({
        "contractVersion": 0,
        "operation": "signPdf",
        "signatureKind": "approval",
        "signerAlias": "yampdf-product",
        "certifierAlias": "operator",
        "inputs": [certified_path.to_string_lossy()],
        "outputPath": approved_path.to_string_lossy(),
        "overwrite": false,
    }));
    let approval_ms = approval_started.elapsed().as_millis();
    assert_signed_file(&approval_header, &approval_bytes, &approved_path);
    drop(approval_bytes);
    assert_exact_prefix(&certified_path, &approved_path);
    let approved_bytes = fs::metadata(&approved_path).unwrap().len();
    let approval_worker_hwm_kib = worker_peak_rss_kib(worker_pid);

    let roots = [
        String::from_utf8(operator.pem.clone()).unwrap(),
        String::from_utf8(product.pem.clone()).unwrap(),
    ];
    let verify_started = Instant::now();
    let (verify_header, verify_payload) = worker_request(&mut stdin, &mut stdout, &json!({
        "contractVersion": 0,
        "operation": "verifySignatures",
        "inputs": [approved_path.to_string_lossy()],
        "trustedRootsPem": roots,
    }));
    let verify_ms = verify_started.elapsed().as_millis();
    assert_eq!(verify_header["ok"], true);
    let verification: Value = serde_json::from_slice(&verify_payload).unwrap();
    let signatures = verification["signatures"].as_array().unwrap();
    assert_eq!(signatures.len(), 2);
    assert_eq!(signatures[0]["cryptographicallyValid"], true);
    assert_eq!(signatures[0]["trustedChain"], true);
    assert_eq!(signatures[0]["coversCurrentRevision"], false);
    assert_eq!(signatures[1]["cryptographicallyValid"], true);
    assert_eq!(signatures[1]["trustedChain"], true);
    assert_eq!(signatures[1]["coversCurrentRevision"], true);
    let fingerprint_hex = |fingerprint: &[u8; 32]| fingerprint.iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    assert_eq!(signatures[0]["signerCertificateFingerprintsSha256"][0], fingerprint_hex(&operator.fingerprint));
    assert_eq!(signatures[1]["signerCertificateFingerprintsSha256"][0], fingerprint_hex(&product.fingerprint));
    let verify_worker_hwm_kib = worker_peak_rss_kib(worker_pid);

    let qpdf_started = Instant::now();
    let checked = signing_qpdf(&approved_path, &["--check"]);
    assert!(checked.status.success(), "qpdf --check failed: {}", String::from_utf8_lossy(&checked.stderr));
    let page_count = signing_qpdf(&approved_path, &["--show-npages"]);
    assert!(page_count.status.success(), "qpdf page count failed: {}", String::from_utf8_lossy(&page_count.stderr));
    assert_eq!(String::from_utf8_lossy(&page_count.stdout).trim(), COUNT.to_string());
    let qpdf_ms = qpdf_started.elapsed().as_millis();

    let worker_stderr = worker_stderr(child, stdin, stdout);
    assert!(!worker_stderr.contains(passphrase));
    assert!(!worker_stderr.contains(signer_config.to_string_lossy().as_ref()));
    assert!(!worker_stderr.contains("private key"));

    eprintln!("optional_stack_profile worker={} count={COUNT} input_bytes={input_bytes} merge_request_bytes={merge_request_bytes} merged_bytes={merged_bytes} certified_bytes={certified_bytes} approved_bytes={approved_bytes} generation_ms={generation_ms} merge_files_ms={merge_ms} inspect_geometry_ms={inspect_ms} certification_ms={certification_ms} approval_ms={approval_ms} verify_ms={verify_ms} qpdf_check_and_count_ms={qpdf_ms} total_ms={} worker_VmHWM_kib_after_merge={merge_worker_hwm_kib:?} after_inspect={inspect_worker_hwm_kib:?} after_certification={certification_worker_hwm_kib:?} after_approval={approval_worker_hwm_kib:?} after_verify={verify_worker_hwm_kib:?}", worker_path.display(), started.elapsed().as_millis());
}
