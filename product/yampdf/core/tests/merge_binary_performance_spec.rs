//! Bounded merge scaling and fidelity through the worker's path and inline-byte routes.
//!
//! This uses the shared mixed S3 corpus, not synthetic PDFs. Timings are
//! reported for comparison only; graph estimates are structural counters and
//! are not measurements of allocator use or process RSS.

use std::path::PathBuf;
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use lopdf::{Document, Dictionary, Object, Stream};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use yampdf::pdf_service::inspect;
use yampdf::worker_service::handle;

const COUNTS: [usize; 3] = [1, 8, 32];
const SAMPLES: usize = 5;

fn corpus_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../.cache/yampdf/image-corpus/v1")
}

fn source_paths() -> [PathBuf; 3] {
    let root = corpus_dir();
    [
        root.join("pdf-v1.4-flate-masks-colors.pdf"),
        root.join("pdf-v1.7-dct-icc.pdf"),
        root.join("pdf-v1.7-mixed-ascii85-dct-flate.pdf"),
    ]
}

fn take_frame<'a>(bytes: &'a [u8], offset: &mut usize) -> (Value, &'a [u8]) {
    assert!(bytes.len() - *offset >= 4, "truncated frame length");
    let header_len = u32::from_be_bytes(bytes[*offset..*offset + 4].try_into().unwrap()) as usize;
    *offset += 4;
    let header_end = offset.checked_add(header_len).expect("frame header offset");
    assert!(header_end <= bytes.len(), "truncated frame header");
    let header: Value = serde_json::from_slice(&bytes[*offset..header_end]).expect("JSON frame header");
    *offset = header_end;
    let payload_len = header["payloadLength"].as_u64().expect("payloadLength") as usize;
    let payload_end = offset.checked_add(payload_len).expect("frame payload offset");
    assert!(payload_end <= bytes.len(), "truncated frame payload");
    let payload = &bytes[*offset..payload_end];
    *offset = payload_end;
    (header, payload)
}

fn pdf_payload(frame: &[u8]) -> Vec<u8> {
    let mut offset = 0;
    let (header, payload) = take_frame(frame, &mut offset);
    assert_eq!(header["ok"], true);
    assert_eq!(header["kind"], "pdf");
    assert_eq!(offset, frame.len(), "unexpected extra path-route frame");
    payload.to_vec()
}

fn inline_response(frame: &[u8]) -> (Vec<u8>, Value) {
    let mut offset = 0;
    let (pdf_header, pdf) = take_frame(frame, &mut offset);
    assert_eq!(pdf_header["ok"], true);
    assert_eq!(pdf_header["kind"], "pdf");
    let (inspection_header, inspection) = take_frame(frame, &mut offset);
    assert_eq!(inspection_header["ok"], true);
    assert_eq!(inspection_header["kind"], "json");
    assert_eq!(offset, frame.len(), "unexpected trailing inline-route data");
    (pdf.to_vec(), serde_json::from_slice(inspection).expect("inspection payload"))
}

fn merge_request(paths: &[String], encoded: Option<&[Vec<u8>]>) -> String {
    let mut job = json!({ "contractVersion": 0, "operation": "merge" });
    if let Some(inputs) = encoded {
        job["inputsBase64"] = json!(inputs.iter().map(|bytes| STANDARD.encode(bytes)).collect::<Vec<_>>());
        job["includeInspection"] = json!(true);
        job["includeMergeMetrics"] = json!(true);
    } else {
        job["inputs"] = json!(paths);
    }
    job.to_string()
}

fn hex_sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect()
}

fn resolve<'a>(doc: &'a Document, object: &'a Object) -> &'a Object {
    let mut current = object;
    for _ in 0..32 {
        match current {
            Object::Reference(id) => current = doc.get_object(*id).expect("resource reference resolves"),
            _ => return current,
        }
    }
    panic!("resource reference nesting exceeds expected depth");
}

fn resources_for_page<'a>(doc: &'a Document, page_id: (u32, u16)) -> &'a Dictionary {
    let (direct, ids) = doc.get_page_resources(page_id).expect("page resources");
    if let Some(resources) = direct {
        return resources;
    }
    let id = *ids.first().expect("page has direct or indirect resources");
    doc.get_dictionary(id).expect("indirect resources dictionary")
}

fn optional_int(dict: &Dictionary, key: &[u8]) -> Option<i64> {
    dict.get(key).ok().and_then(|value| value.as_i64().ok())
}

fn filter_names(dict: &Dictionary) -> Vec<String> {
    match dict.get(b"Filter") {
        Ok(Object::Name(name)) => vec![String::from_utf8_lossy(name).into_owned()],
        Ok(Object::Array(items)) => items.iter().map(|item| {
            String::from_utf8_lossy(item.as_name().expect("filter name")).into_owned()
        }).collect(),
        _ => Vec::new(),
    }
}

fn image_signature(doc: &Document, image: &Stream) -> Value {
    let dict = &image.dict;
    let soft_mask = dict.get(b"SMask").ok().map(|object| {
        let mask = resolve(doc, object).as_stream().expect("soft mask image stream");
        json!({
            "width": optional_int(&mask.dict, b"Width"),
            "height": optional_int(&mask.dict, b"Height"),
            "contentSha256": hex_sha(&mask.content),
        })
    });
    let color_space = match dict.get(b"ColorSpace") {
        Ok(Object::Name(name)) => json!({"device": String::from_utf8_lossy(name)}),
        Ok(Object::Array(items)) if items.first().and_then(|item| item.as_name().ok()) == Some(b"ICCBased") => {
            let profile = items.get(1).map(|object| resolve(doc, object).as_stream().expect("ICC profile stream"));
            json!({
                "iccN": profile.and_then(|stream| stream.dict.get(b"N").ok().and_then(|n| n.as_i64().ok())),
                "profileSha256": profile.map(|stream| hex_sha(&stream.content)),
            })
        }
        Ok(other) => json!({"other": format!("{other:?}")}),
        Err(_) => Value::Null,
    };
    json!({
        "width": optional_int(dict, b"Width"),
        "height": optional_int(dict, b"Height"),
        "bitsPerComponent": optional_int(dict, b"BitsPerComponent"),
        "filters": filter_names(dict),
        "decodeParms": dict.get(b"DecodeParms").ok().map(|value| format!("{value:?}")),
        "decode": dict.get(b"Decode").ok().map(|value| format!("{value:?}")),
        "imageMask": dict.get(b"ImageMask").ok().map(|value| format!("{value:?}")),
        "interpolate": dict.get(b"Interpolate").ok().map(|value| format!("{value:?}")),
        "contentSha256": hex_sha(&image.content),
        "colorSpace": color_space,
        "hasHardMask": dict.get(b"Mask").is_ok(),
        "hardMask": dict.get(b"Mask").ok().map(|value| format!("{value:?}")),
        "softMask": soft_mask,
    })
}

fn all_image_signatures(doc: &Document) -> Vec<Value> {
    let mut images = doc.objects.values().filter_map(|object| object.as_stream().ok()).filter(|stream| {
        stream.dict.get(b"Subtype").ok().and_then(|value| value.as_name().ok()) == Some(b"Image")
    }).map(|stream| image_signature(doc, stream)).collect::<Vec<_>>();
    images.sort_by_key(Value::to_string);
    images
}

fn page_image_signatures(doc: &Document, page_id: (u32, u16)) -> Vec<Value> {
    let resources = resources_for_page(doc, page_id);
    let xobjects = resources.get(b"XObject").expect("page XObjects");
    let xobjects = resolve(doc, xobjects).as_dict().expect("XObject dictionary");
    let mut images = xobjects.iter().filter_map(|(_, object)| {
        match resolve(doc, object) {
            Object::Stream(stream)
                if stream.dict.get(b"Subtype").ok().and_then(|value| value.as_name().ok()) == Some(b"Image") =>
                    Some(image_signature(doc, stream)),
            _ => None,
        }
    }).collect::<Vec<_>>();
    images.sort_by_key(Value::to_string);
    images
}

fn assert_all_references_resolve(doc: &Document) {
    fn visit(doc: &Document, object: &Object) {
        match object {
            Object::Reference(id) => assert!(doc.objects.contains_key(id), "dangling reference {id:?}"),
            Object::Array(items) => items.iter().for_each(|item| visit(doc, item)),
            Object::Dictionary(dict) => dict.iter().for_each(|(_, item)| visit(doc, item)),
            Object::Stream(stream) => stream.dict.iter().for_each(|(_, item)| visit(doc, item)),
            _ => {}
        }
    }
    for object in doc.objects.values() { visit(doc, object); }
    for (_, object) in doc.trailer.iter() { visit(doc, object); }
}

fn p50(samples: &mut [Duration]) -> Duration {
    samples.sort_unstable();
    samples[samples.len() / 2]
}

fn ratio(label: &str, small: usize, large: usize) -> f64 {
    assert!(small > 0, "{label} baseline must be nonzero");
    large as f64 / small as f64
}

fn assert_close_ratio(label: &str, small: usize, large: usize, expected: f64, tolerance: f64) {
    let actual = ratio(label, small, large);
    assert!((actual - expected).abs() <= tolerance, "{label} ratio {actual:.3} differs from {expected:.3} ± {tolerance:.3}");
}

#[test]
fn shared_corpus_path_and_inline_merge_preserve_graph_and_scale() {
    let paths = source_paths();
    let source_bytes = paths.iter().map(|path| std::fs::read(path).expect("generated S3 PDF fixture")).collect::<Vec<_>>();
    let source_docs = source_bytes.iter().map(|bytes| Document::load_mem(bytes).expect("load S3 source PDF")).collect::<Vec<_>>();
    let source_page_ids = source_docs.iter().map(|doc| *doc.get_pages().values().next().expect("one corpus page")).collect::<Vec<_>>();
    let source_image_signatures = source_docs.iter().zip(source_page_ids.iter()).map(|(doc, page)| page_image_signatures(doc, *page)).collect::<Vec<_>>();
    let source_all_image_signatures = source_docs.iter().map(all_image_signatures).collect::<Vec<_>>();
    assert!(source_image_signatures.iter().all(|images| !images.is_empty()));

    let mut records = Vec::new();
    for count in COUNTS {
        let input_indices = (0..count).map(|index| index % source_bytes.len()).collect::<Vec<_>>();
        let inputs = input_indices.iter().map(|index| source_bytes[*index].clone()).collect::<Vec<_>>();
        let path_strings = input_indices.iter().map(|index| paths[*index].to_string_lossy().into_owned()).collect::<Vec<_>>();
        let expected_input_bytes = inputs.iter().map(Vec::len).sum::<usize>();
        let expected_image_signatures = input_indices.iter().map(|index| source_image_signatures[*index].clone()).collect::<Vec<_>>();
        let mut expected_all_image_signatures = input_indices.iter().flat_map(|index| source_all_image_signatures[*index].clone()).map(|signature| signature.to_string()).collect::<Vec<_>>();
        expected_all_image_signatures.sort();
        expected_all_image_signatures.dedup();

        let inline_line = merge_request(&[], Some(&inputs));
        let mut path_samples = Vec::with_capacity(SAMPLES);
        let mut inline_samples = Vec::with_capacity(SAMPLES);
        let mut path_pdf: Option<Vec<u8>> = None;
        let mut inline_result: Option<(Vec<u8>, Value)> = None;
        for _ in 0..SAMPLES {
            let path_started = Instant::now();
            let current_path_pdf = pdf_payload(&handle(&merge_request(&path_strings, None), None));
            path_samples.push(path_started.elapsed());
            if let Some(previous) = &path_pdf {
                assert_eq!(&current_path_pdf, previous, "path route output must be deterministic for {count} inputs");
            } else {
                path_pdf = Some(current_path_pdf);
            }

            let inline_started = Instant::now();
            let current_inline_result = inline_response(&handle(&inline_line, None));
            inline_samples.push(inline_started.elapsed());
            if let Some((previous_pdf, previous_inspection)) = &inline_result {
                assert_eq!(&current_inline_result.0, previous_pdf, "inline route PDF must be deterministic for {count} inputs");
                assert_eq!(&current_inline_result.1["mergeMetrics"], &previous_inspection["mergeMetrics"], "inline merge metrics must be deterministic for {count} inputs");
            } else {
                inline_result = Some(current_inline_result);
            }
        }
        let path_pdf = path_pdf.expect("path samples");
        let (inline_pdf, inspection) = inline_result.expect("inline samples");
        let path_p50 = p50(&mut path_samples);
        let inline_p50 = p50(&mut inline_samples);
        assert_eq!(inline_pdf, path_pdf, "path and inline-byte routes must produce exact PDF bytes for {count} inputs");
        assert_eq!(inspection["pages"].as_u64().unwrap() as usize, count);
        assert_eq!(inspection["encrypted"], false);

        let metrics = &inspection["mergeMetrics"];
        assert_eq!(metrics["decodedDocuments"].as_u64().unwrap() as usize, count);
        assert_eq!(metrics["decodedBytes"].as_u64().unwrap() as usize, expected_input_bytes);
        assert_eq!(metrics["sourcePages"].as_u64().unwrap() as usize, count);
        assert_eq!(metrics["requestBytes"].as_u64().unwrap() as usize, inline_line.len());
        assert_eq!(metrics["outputBytes"].as_u64().unwrap() as usize, inline_pdf.len());
        for field in ["sourceObjectIds", "importedObjects", "remappedReferences", "cumulativeEstimatedParsedGraphBytes", "estimatedOutputGraphBytes", "estimatedPeakRetainedGraphBytes"] {
            assert!(metrics[field].as_u64().unwrap() > 0, "{field} must report measured structural work");
        }

        let document = Document::load_mem(&inline_pdf).expect("load merged output");
        assert_all_references_resolve(&document);
        let output_pages = document.get_pages();
        assert_eq!(output_pages.len(), count);

        let mut expected_boxes = Vec::with_capacity(count);
        for (page_index, input_index) in input_indices.iter().copied().enumerate() {
            let source_info = inspect(&source_bytes[input_index], "merge-performance-source").expect("inspect source page");
            assert_eq!(source_info.pages, 1);
            expected_boxes.push(source_info.boxes_mm[0]);
            let output_page = *output_pages.get(&((page_index + 1) as u32)).expect("merged page order");
            assert_eq!(page_image_signatures(&document, output_page), expected_image_signatures[page_index], "page {page_index} resource XObjects must match its source");
            assert_eq!(document.get_page_content(output_page), source_docs[input_index].get_page_content(source_page_ids[input_index]), "page {page_index} content stream must remain byte-identical after decoding");
        }
        let merged_info = inspect(&inline_pdf, "merge-performance-output").expect("inspect merged output");
        assert_eq!(merged_info.boxes_mm.len(), expected_boxes.len());
        for (page, (actual, expected)) in merged_info.boxes_mm.iter().zip(expected_boxes.iter()).enumerate() {
            assert!((actual.0 - expected.0).abs() < 0.01, "page {page} width {actual:?} != {expected:?}");
            assert!((actual.1 - expected.1).abs() < 0.01, "page {page} height {actual:?} != {expected:?}");
        }

        let output_image_signatures = all_image_signatures(&document).into_iter().map(|signature| signature.to_string()).collect::<Vec<_>>();
        assert_eq!(output_image_signatures, expected_all_image_signatures, "all unique source image and mask streams remain byte-identical");
        let all_images = document.objects.values().filter_map(|object| object.as_stream().ok()).filter(|stream| {
            stream.dict.get(b"Subtype").ok().and_then(|value| value.as_name().ok()) == Some(b"Image")
        }).collect::<Vec<_>>();
        assert!(all_images.iter().any(|stream| stream.dict.get(b"SMask").is_ok()), "soft masks survive the merge");
        assert!(all_images.iter().any(|stream| stream.dict.get(b"Mask").is_ok()), "hard color-key masks survive the merge");
        let rgb_icc_profiles = document.objects.values().filter_map(|object| object.as_stream().ok()).filter(|stream| {
            stream.dict.get(b"N").ok().and_then(|value| value.as_i64().ok()) == Some(3)
        }).collect::<Vec<_>>();
        assert!(!rgb_icc_profiles.is_empty(), "the three-channel ICC profile survives the merge");
        assert!(rgb_icc_profiles.iter().all(|profile| profile.decompressed_content().expect("decode ICC stream")[36..40] == *b"acsp"));

        records.push((count, metrics.clone(), inline_pdf.len(), path_p50, inline_p50));
    }

    let eight = &records[1].1;
    let thirty_two = &records[2].1;
    for field in ["decodedBytes", "sourceObjectIds", "importedObjects", "remappedReferences", "cumulativeEstimatedParsedGraphBytes", "estimatedPeakRetainedGraphBytes", "requestBytes"] {
        assert_close_ratio(field, eight[field].as_u64().unwrap() as usize, thirty_two[field].as_u64().unwrap() as usize, 4.0, 0.18);
    }
    for (small, large, input_growth) in [(&records[0].1, eight, 8.0), (eight, thirty_two, 4.0)] {
        for field in ["estimatedOutputGraphBytes", "outputBytes"] {
            let growth = ratio(field, small[field].as_u64().unwrap() as usize, large[field].as_u64().unwrap() as usize);
            assert!((1.0..=input_growth + 0.18).contains(&growth), "{field} growth {growth:.3} must be monotone and bounded by input scaling {input_growth:.3}");
        }
    }
    eprintln!("shared_corpus_merge(count,decoded_bytes,source_ids,imported,remapped,cumulative_graph_est,output_graph_est,peak_graph_est,output_bytes,request_bytes,path_p50_us,inline_p50_us (samples={SAMPLES})={:?}", records.iter().map(|(count, metrics, output_bytes, path_time, inline_time)| (
        *count,
        metrics["decodedBytes"].as_u64().unwrap(),
        metrics["sourceObjectIds"].as_u64().unwrap(),
        metrics["importedObjects"].as_u64().unwrap(),
        metrics["remappedReferences"].as_u64().unwrap(),
        metrics["cumulativeEstimatedParsedGraphBytes"].as_u64().unwrap(),
        metrics["estimatedOutputGraphBytes"].as_u64().unwrap(),
        metrics["estimatedPeakRetainedGraphBytes"].as_u64().unwrap(),
        *output_bytes,
        metrics["requestBytes"].as_u64().unwrap(),
        path_time.as_micros(),
        inline_time.as_micros(),
    )).collect::<Vec<_>>());
}
