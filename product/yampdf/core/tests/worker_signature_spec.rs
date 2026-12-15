//! Worker-level read-only PDF signature verification contract.
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use yampdf::transport::worker_service::handle;

fn response(job: Value) -> (Value, Vec<u8>) {
	let frame = handle(&job.to_string(), None);
	let header_len = u32::from_be_bytes(frame[..4].try_into().unwrap()) as usize;
	let header: Value = serde_json::from_slice(&frame[4..4 + header_len]).unwrap();
	let body = frame[4 + header_len..].to_vec();
	(header, body)
}

#[cfg(feature = "pdf-signatures")]
fn payload(job: Value) -> Value {
	let (header, bytes) = response(job);
	assert_eq!(header["ok"], true, "{header}");
	assert_eq!(header["kind"], "json", "{header}");
	assert_eq!(header["payloadLength"], bytes.len());
	serde_json::from_slice(&bytes).unwrap()
}

fn error(job: Value) -> (String, String) {
	let (header, body) = response(job);
	assert_eq!(header["ok"], false, "{header}");
	assert!(body.is_empty(), "refusals carry no payload");
	(header["code"].as_str().unwrap_or_default().into(), header["message"].as_str().unwrap_or_default().into())
}

fn job_with_pdf(pdf: &[u8], roots: &[&str]) -> Value {
	json!({
		"contractVersion": 0,
		"operation": "verifySignatures",
		"bytesBase64": STANDARD.encode(pdf),
		"trustedRootsPem": roots,
	})
}

#[cfg(not(feature = "pdf-signatures"))]
#[test]
fn disabled_optional_feature_returns_a_stable_unsupported_diagnostic() {
	let pdf = include_bytes!("fixtures/signatures/certification.pdf");
	let root = std::str::from_utf8(include_bytes!("fixtures/signatures/operator-root.pem")).unwrap();
	let (code, message) = error(job_with_pdf(pdf, &[root]));
	assert_eq!(code, "UNSUPPORTED_CAPABILITY");
	assert_eq!(message, "PDF signature verification requires the optional pdf-signatures feature");
}

#[cfg(feature = "pdf-signatures")]
#[test]
fn byte_and_regular_file_jobs_verify_the_same_exact_signed_revision_with_explicit_trust() {
	let pdf = include_bytes!("fixtures/signatures/certification.pdf");
	let root = std::str::from_utf8(include_bytes!("fixtures/signatures/operator-root.pem")).unwrap();
	let byte_result = payload(job_with_pdf(pdf, &[root]));
	let signature = &byte_result["signatures"][0];
	assert_eq!(byte_result["signatures"].as_array().unwrap().len(), 1);
	assert_eq!(signature["signedRevisionBytes"], pdf.len());
	assert_eq!(signature["coversCurrentRevision"], true);
	assert_eq!(signature["cryptographicallyValid"], true);
	assert_eq!(signature["trustedChain"], true);
	let fingerprint = signature["signerCertificateFingerprintsSha256"][0].as_str().unwrap();
	assert_eq!(fingerprint.len(), 64);
	assert!(fingerprint.bytes().all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase()));

	let path = std::env::temp_dir().join(format!("yampdf-signature-{}-{}.pdf", std::process::id(), pdf.len()));
	std::fs::write(&path, pdf).unwrap();
	let path_result = payload(json!({
		"contractVersion": 0, "operation": "verifySignatures",
		"inputs": [path.to_string_lossy()], "trustedRootsPem": [root],
	}));
	std::fs::remove_file(&path).unwrap();
	assert_eq!(path_result, byte_result);
}

#[cfg(feature = "pdf-signatures")]
#[test]
fn trust_is_explicit_and_cryptographic_validity_is_separate_from_chain_trust() {
	let pdf = include_bytes!("fixtures/signatures/certification.pdf");
	let unrelated = std::str::from_utf8(include_bytes!("fixtures/signatures/product-root.pem")).unwrap();
	let no_roots = payload(job_with_pdf(pdf, &[]));
	assert_eq!(no_roots["signatures"][0]["cryptographicallyValid"], true);
	assert_eq!(no_roots["signatures"][0]["trustedChain"], Value::Null);
	let untrusted = payload(job_with_pdf(pdf, &[unrelated]));
	assert_eq!(untrusted["signatures"][0]["cryptographicallyValid"], true);
	assert_eq!(untrusted["signatures"][0]["trustedChain"], false);
}

#[cfg(feature = "pdf-signatures")]
#[test]
fn dual_revision_report_preserves_oldest_to_newest_coverage() {
	let pdf = include_bytes!("fixtures/signatures/dual-signed.pdf");
	let operator = std::str::from_utf8(include_bytes!("fixtures/signatures/operator-root.pem")).unwrap();
	let product = std::str::from_utf8(include_bytes!("fixtures/signatures/product-root.pem")).unwrap();
	let result = payload(job_with_pdf(pdf, &[operator, product]));
	let signatures = result["signatures"].as_array().unwrap();
	assert_eq!(signatures.len(), 2);
	assert!(signatures[0]["signedRevisionBytes"].as_u64().unwrap() < signatures[1]["signedRevisionBytes"].as_u64().unwrap());
	assert_eq!(signatures[0]["coversCurrentRevision"], false);
	assert_eq!(signatures[1]["coversCurrentRevision"], true);
	assert!(signatures.iter().all(|signature| signature["cryptographicallyValid"] == true && signature["trustedChain"] == true));
}

#[cfg(feature = "pdf-signatures")]
#[test]
fn malformed_inputs_and_unbounded_paths_or_trust_roots_are_refused() {
	use yampdf::pdf::signature_cms_service::MAX_VERIFIED_CONTENT;
	let pdf = include_bytes!("fixtures/signatures/certification.pdf");
	let bytes = STANDARD.encode(pdf);
	for (job, expected) in [
		(json!({"contractVersion":0,"operation":"verifySignatures"}), "exactly one PDF path or bytesBase64"),
		(json!({"contractVersion":0,"operation":"verifySignatures","bytesBase64":bytes,"inputs":["ignored.pdf"]}), "exactly one PDF path or bytesBase64"),
		(json!({"contractVersion":0,"operation":"verifySignatures","bytesBase64":bytes,"trustedRootsPem":"not-an-array"}), "trustedRootsPem must be an array"),
		(json!({"contractVersion":0,"operation":"verifySignatures","bytesBase64":bytes,"trustedRootsPem":["x".repeat(65537)]}), "65536-byte limit"),
		(json!({"contractVersion":0,"operation":"verifySignatures","bytesBase64":bytes,"trustedRootsPem":vec!["x";17]}), "16-anchor limit"),
	] {
		let (code, message) = error(job);
		assert_eq!(code, "INVALID_INPUT");
		assert!(message.contains(expected), "{message}");
	}
	let (code, message) = error(json!({"contractVersion":0,"operation":"verifySignatures","bytesBase64":bytes,"trustedRootsPem":["not a PEM certificate"]}));
	assert_eq!(code, "INVALID_INPUT");
	assert!(message.contains("PEM X.509 certificate"));

	let directory = std::env::temp_dir().join(format!("yampdf-signature-dir-{}", std::process::id()));
	std::fs::create_dir_all(&directory).unwrap();
	let (code, message) = error(json!({"contractVersion":0,"operation":"verifySignatures","inputs":[directory.to_string_lossy()]}));
	assert_eq!(code, "INVALID_INPUT");
	assert!(message.contains("regular file"));
	std::fs::remove_dir(&directory).unwrap();

	let oversized = std::env::temp_dir().join(format!("yampdf-signature-oversize-{}", std::process::id()));
	let file = std::fs::File::create(&oversized).unwrap();
	file.set_len(MAX_VERIFIED_CONTENT as u64 + 1).unwrap();
	drop(file);
	let (code, message) = error(json!({"contractVersion":0,"operation":"verifySignatures","inputs":[oversized.to_string_lossy()]}));
	assert_eq!(code, "INVALID_INPUT");
	assert!(message.contains("size limit"));
	std::fs::remove_file(oversized).unwrap();

	let (code, message) = error(json!({"contractVersion":0,"operation":"verifySignatures","inputs":["p".repeat(4097)]}));
	assert_eq!(code, "INVALID_INPUT");
	assert!(message.contains("4096 bytes"));
}
