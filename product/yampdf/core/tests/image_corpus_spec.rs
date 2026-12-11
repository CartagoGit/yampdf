//! Deterministic corpus image source encoder and corpus contract checks.
//!
//! The TypeScript fixture tool sets YAMPDF_CORPUS_JPEG_OUT when it needs the
//! one DCT source. JPEG bytes are produced by the version locked for the core,
//! so corpus generation does not depend on host ImageMagick or the network.

use std::path::PathBuf;

use jpeg_encoder::{ColorType, Encoder, SamplingFactor};
use lopdf::{Document, Object};
use sha2::{Digest, Sha256};
use yampdf::contract::job_contract::ImageOptimization;
use yampdf::pdf_service::{inspect, optimize_rendered_pdf_with_policy};

#[test]
fn export_deterministic_jpeg_source() {
    let Ok(path) = std::env::var("YAMPDF_CORPUS_JPEG_OUT") else {
        return;
    };
    let width = 32u16;
    let height = 24u16;
    let mut pixels = Vec::with_capacity(width as usize * height as usize * 3);
    for y in 0..height {
        for x in 0..width {
            let checker = ((x / 4) + (y / 4)) % 2 == 0;
            pixels.extend_from_slice(if checker {
                &[220, 32, 24]
            } else {
                &[16, 104, 224]
            });
        }
    }
    let mut encoded = Vec::new();
    let mut encoder = Encoder::new(&mut encoded, 94);
    encoder.set_sampling_factor(SamplingFactor::F_1_1);
    encoder.encode(&pixels, width, height, ColorType::Rgb).unwrap();
    std::fs::write(path, encoded).unwrap();
}

fn corpus_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../.cache/yampdf/image-corpus/v1")
}

fn checksum(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect::<Vec<_>>().join("")
}

#[test]
fn generated_corpus_has_real_versions_filters_color_profiles_and_masks() {
    let dir = corpus_dir();
    let manifest: serde_json::Value = serde_json::from_slice(
        &std::fs::read(dir.join("../../../../fixtures/image-corpus/manifest.json")).expect("run image-corpus.script.ts --verify first"),
    ).unwrap();
    assert_eq!(manifest["version"], 1);
    let colors = &manifest["measurements"]["colors"];
    let vector = |key: &str| -> Vec<u8> {
        colors[key].as_array().unwrap().iter().map(|value| value.as_u64().unwrap() as u8).collect()
    };
    let rgb_samples = vector("rgb");
    let gray_samples = vector("gray");
    let cmyk_samples = vector("cmyk");
    assert_eq!(rgb_samples.len(), 18);
    assert_eq!(gray_samples, vec![0, 32, 96, 160, 224, 255]);
    assert_eq!(cmyk_samples.len(), 16);
    let soft_rgb_sha = colors["checksums"]["softMaskRgb"].as_str().unwrap();
    let soft_alpha_sha = colors["checksums"]["softMaskAlpha"].as_str().unwrap();
    let qr_sha = manifest["measurements"]["qrPng"]["decodedPixelSha256"].as_str().unwrap();
    let profile = std::fs::read(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/image-corpus/sources/icc/sRGB_v4_ICC_preference.icc")).unwrap();
    assert_eq!(u32::from_be_bytes(profile[0..4].try_into().unwrap()) as usize, profile.len());
    assert_eq!(&profile[16..20], b"RGB ");
    assert_eq!(&profile[36..40], b"acsp");

    let cases = [
        ("pdf-v1.4-flate-masks-colors.pdf", "1.4", 215.9, 279.4),
        ("pdf-v1.7-dct-icc.pdf", "1.7", 127.0, 176.3888888889),
        ("pdf-v1.7-mixed-ascii85-dct-flate.pdf", "1.7", 127.0, 176.3888888889),
    ];
    let mut image_counts = Vec::new();
    for (name, version, width_mm, height_mm) in cases {
        let bytes = std::fs::read(dir.join(name)).unwrap();
        let doc = Document::load_mem(&bytes).unwrap();
        assert_eq!(doc.version, version);
        let result = inspect(&bytes, "image-corpus").unwrap();
        assert_eq!(result.pages, 1);
        assert!((result.boxes_mm[0].0 - width_mm).abs() < 0.02, "{name} page width");
        assert!((result.boxes_mm[0].1 - height_mm).abs() < 0.02, "{name} page height");
        let mut count = 0;
        let mut has_hard_mask = false;
        let mut has_soft_mask = false;
        let mut has_rgb_icc = false;
        let mut filter_names = Vec::new();
        let mut image_dimensions = Vec::new();
        for object in doc.objects.values() {
            let Object::Stream(stream) = object else { continue };
            if stream.dict.get(b"N").is_ok() {
                assert_eq!(stream.decompressed_content().unwrap()[36..40], *b"acsp");
                has_rgb_icc |= stream.dict.get(b"N").unwrap().as_i64().unwrap() == 3;
            }
            if stream.dict.get(b"Subtype").ok().and_then(|value| value.as_name().ok()) != Some(b"Image") { continue; }
            count += 1;
            let width = stream.dict.get(b"Width").unwrap().as_i64().unwrap() as usize;
            let height = stream.dict.get(b"Height").unwrap().as_i64().unwrap() as usize;
            image_dimensions.push((width, height));
            has_hard_mask |= stream.dict.get(b"Mask").is_ok();
            has_soft_mask |= stream.dict.get(b"SMask").is_ok();
            if let Ok(filter) = stream.dict.get(b"Filter") {
                match filter {
                    Object::Name(name) => filter_names.push(String::from_utf8_lossy(name).to_string()),
                    Object::Array(names) => filter_names.extend(names.iter().filter_map(|name| name.as_name().ok()).map(|name| String::from_utf8_lossy(name).to_string())),
                    _ => panic!("unexpected image filter shape"),
                }
            }
			let contains_dct = match stream.dict.get(b"Filter") {
				Ok(Object::Name(name)) => name.as_slice() == b"DCTDecode",
				Ok(Object::Array(filters)) => filters.iter().any(|filter| filter.as_name().ok() == Some(b"DCTDecode")),
				_ => false,
			};
			if !contains_dct {
                let decoded = stream.decompressed_content().expect("Flate and ASCII85 image filters decode");
                match (width, height) {
                    (367, 145) => assert_eq!(checksum(&decoded), qr_sha, "QR/barcode decoded source pixels"),
                    (3, 2) => assert_eq!(decoded, rgb_samples, "RGB sample vector"),
                    (6, 1) => assert_eq!(decoded, gray_samples, "grayscale sample vector"),
                    (4, 1) => assert_eq!(decoded, cmyk_samples, "CMYK sample vector"),
                    (16, 16) if stream.dict.get(b"ColorSpace").ok().and_then(|space| space.as_name().ok()) == Some(b"DeviceGray") => {
                        assert_eq!(checksum(&decoded), soft_alpha_sha, "soft-mask alpha pixels");
                    }
                    (16, 16) => assert_eq!(checksum(&decoded), soft_rgb_sha, "soft-mask RGB pixels"),
                    _ => {}
                }
            }
        }
        assert!(count >= 1);
        if name.starts_with("pdf-v1.4") { assert!(has_hard_mask && has_soft_mask && has_rgb_icc); }
        if name.contains("dct-icc") { assert!(has_rgb_icc); assert!(filter_names.contains(&"DCTDecode".to_owned())); }
        if name.contains("mixed") {
            assert!(filter_names.contains(&"ASCII85Decode".to_owned()));
            assert!(filter_names.contains(&"DCTDecode".to_owned()));
            assert!(filter_names.contains(&"FlateDecode".to_owned()));
        }
        image_dimensions.sort_unstable();
        if name.starts_with("pdf-v1.4") {
            assert_eq!(image_dimensions, vec![(3, 2), (4, 1), (4, 4), (6, 1), (16, 16), (16, 16), (367, 145)]);
        }
        image_counts.push(count);
    }
    assert_eq!(image_counts, vec![7, 1, 2]);

    let qr_png = std::fs::read(dir.join("qr-barcode.png")).unwrap();
    assert_eq!(&qr_png[..8], b"\x89PNG\r\n\x1a\n");
    assert_eq!(u32::from_be_bytes(qr_png[16..20].try_into().unwrap()), 367);
    assert_eq!(u32::from_be_bytes(qr_png[20..24].try_into().unwrap()), 145);
    let alpha_png = std::fs::read(dir.join("transparent-rgba.png")).unwrap();
    assert_eq!(alpha_png[25], 6, "transparent source is RGBA PNG");
}

fn corpus_qr_as_rgb_pdf() -> Vec<u8> {
    let path = corpus_dir().join("pdf-v1.4-flate-masks-colors.pdf");
    let mut doc = Document::load_mem(&std::fs::read(path).expect("run image-corpus.script.ts --verify first")).unwrap();
    let mut converted = false;
    for object in doc.objects.values_mut() {
        let Ok(stream) = object.as_stream_mut() else { continue };
        if stream.dict.get(b"Subtype").and_then(Object::as_name).ok() != Some(b"Image" as &[u8])
            || stream.dict.get(b"Width").and_then(Object::as_i64).ok() != Some(367)
            || stream.dict.get(b"Height").and_then(Object::as_i64).ok() != Some(145)
        {
            continue;
        }
        assert_eq!(stream.dict.get(b"ColorSpace").and_then(Object::as_name).ok(), Some(b"DeviceGray" as &[u8]));
        let gray = stream.decompressed_content().unwrap();
        let rgb = gray.iter().flat_map(|value| [*value, *value, *value]).collect::<Vec<_>>();
        stream.dict.set("ColorSpace", Object::Name(b"DeviceRGB".to_vec()));
        stream.dict.remove(b"Filter");
        stream.content = rgb;
        stream.compress().unwrap();
        converted = true;
    }
    assert!(converted, "corpus PDF contains the manifest QR/barcode raster");
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

#[test]
fn sharp_high_contrast_corpus_symbol_is_retained_byte_identically() {
    let source = corpus_qr_as_rgb_pdf();
    let mut doc = Document::load_mem(&source).unwrap();
    let result = yampdf::pdf::image_dedup_service::reencode_rgb_image_xobjects_at_quality_before(
        &mut doc, 1, None,
    );
    assert_eq!(result.images_encoded, 0);
    assert!(result.fidelity.iter().any(|entry| entry.protected_symbol && !entry.accepted));
    let output = optimize_rendered_pdf_with_policy(&source, &ImageOptimization::Lossy { quality_percent: 1 }, "image-corpus").unwrap();
    assert_eq!(output, source, "a high-contrast QR/EAN raster is protected from JPEG alteration");
}

#[test]
fn corpus_masks_icc_and_dimensions_stay_byte_identical_when_no_safe_candidate_exists() {
    let path = corpus_dir().join("pdf-v1.4-flate-masks-colors.pdf");
    let source = std::fs::read(path).expect("run image-corpus.script.ts --verify first");
    assert_eq!(optimize_rendered_pdf_with_policy(&source, &ImageOptimization::Lossy { quality_percent: 95 }, "image-corpus").unwrap(), source);
}
