use serde_json::{json, Value};
use yampdf::transport::worker_service::handle;

fn frame(line: Value) -> (Value, Value) {
    let bytes = handle(&line.to_string(), None);
    let header_length = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    let header: Value = serde_json::from_slice(&bytes[4..4 + header_length]).expect("frame header");
    let payload_length = header["payloadLength"].as_u64().expect("payload length") as usize;
    let payload_start = 4 + header_length;
    let payload: Value = serde_json::from_slice(&bytes[payload_start..payload_start + payload_length]).expect("frame payload");
    (header, payload)
}

#[test]
fn capabilities_is_a_pure_worker_operation() {
    let (header, payload) = frame(json!({ "contractVersion": 0, "operation": "capabilities" }));
    assert_eq!(header["ok"], true);
    assert_eq!(header["kind"], "json");
    assert_eq!(payload["format"], "yampdf-capabilities");
    assert_eq!(payload["contractVersion"], 0);
    assert!(payload["operations"].as_array().unwrap().iter().any(|operation| operation["id"] == "merge"));
    assert!(payload["operations"].as_array().unwrap().iter().any(|operation| operation["id"] == "save"));
    let verify = payload["operations"].as_array().unwrap().iter()
        .find(|operation| operation["id"] == "verifySignatures").expect("signature verification operation");
    assert_eq!(verify["requiredFeature"], "pdf-signatures");
    assert_eq!(verify["available"], cfg!(feature = "pdf-signatures"));
}

#[test]
fn capabilities_preserves_contract_version_negotiation() {
    let bytes = handle(r#"{"contractVersion":999,"operation":"capabilities"}"#, None);
    let header_length = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    let header: Value = serde_json::from_slice(&bytes[4..4 + header_length]).expect("error header");
    assert_eq!(header["ok"], false);
    assert_eq!(header["code"], "INVALID_INPUT");
    assert_eq!(header["operation"], "capabilities");
}

#[test]
fn bundled_worker_has_no_signer_aliases_and_does_not_advertise_signing() {
    let (_, payload) = frame(json!({ "contractVersion": 0, "operation": "capabilities" }));
    let signing = payload["operations"].as_array().unwrap().iter()
        .find(|operation| operation["id"] == "signPdf").unwrap();
    assert_eq!(signing["available"], false);
    assert_eq!(signing["requiredFeature"], "pdf-signatures");

    let refusal = handle(r#"{"contractVersion":0,"operation":"signPdf","signatureKind":"certification","signerAlias":"operator","inputs":["unused.pdf"]}"#, None);
    let header_len = u32::from_be_bytes(refusal[..4].try_into().unwrap()) as usize;
    let header: Value = serde_json::from_slice(&refusal[4..4 + header_len]).expect("error header");
    assert_eq!(header["code"], "UNSUPPORTED_CAPABILITY");
}
