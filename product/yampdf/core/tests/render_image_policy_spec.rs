//! Focused optimizer policy acceptance using generated in-memory PDFs.

use lopdf::{dictionary, Dictionary, Document, Object, Stream};
use serde_json::json;
use std::time::Instant;
use yampdf::contract::job_contract::{validate_job, ImageOptimization, Job};
use yampdf::pdf_service::{inspect, optimize_rendered_pdf, optimize_rendered_pdf_with_policy};

fn policy(mode: &str, quality: Option<u8>) -> ImageOptimization {
    let mut job = json!({"contractVersion": 0, "operation": "render", "html": "<p>policy</p>"});
    job["imageOptimization"] = match quality {
        Some(percent) => json!({"mode": mode, "qualityPercent": percent}),
        None => json!({"mode": mode}),
    };
    let Job::Render(render) = validate_job(&job).unwrap() else { panic!("expected render job") };
    render.image_optimization
}

fn policy_merge(bytes: &[u8], mode: &str, quality: Option<u8>) -> Vec<u8> {
    let policy = policy(mode, quality);
    optimize_rendered_pdf_with_policy(bytes, &policy, "image-policy-test").unwrap()
}

fn rgb_pdf(width: usize, height: usize, pixels: &[u8], compressed: bool) -> Vec<u8> {
    assert_eq!(pixels.len(), width * height * 3);
    let mut doc = Document::with_version("1.7");
    let pages_id = doc.new_object_id();
    let page_id = doc.new_object_id();
    let image_id = doc.new_object_id();
    let content_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();
    let mut image_dict = Dictionary::new();
    image_dict.set("Type", Object::Name(b"XObject".to_vec()));
    image_dict.set("Subtype", Object::Name(b"Image".to_vec()));
    image_dict.set("Width", Object::Integer(width as i64));
    image_dict.set("Height", Object::Integer(height as i64));
    image_dict.set("ColorSpace", Object::Name(b"DeviceRGB".to_vec()));
    image_dict.set("BitsPerComponent", Object::Integer(8));
    let mut image = Stream::new(image_dict, pixels.to_vec());
    if compressed { image.compress().unwrap(); }
    doc.objects.insert(image_id, Object::Stream(image));
    doc.objects.insert(content_id, Stream::new(Dictionary::new(), b"q 100 0 0 100 0 0 cm /Im0 Do Q\n".to_vec()).into());
    let mut xobjects = Dictionary::new();
    xobjects.set("Im0", Object::Reference(image_id));
    doc.objects.insert(page_id, dictionary! {
        "Type" => "Page", "Parent" => pages_id,
        "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
        "Resources" => dictionary! { "XObject" => xobjects },
        "Contents" => content_id,
    }.into());
    doc.objects.insert(pages_id, dictionary! { "Type" => "Pages", "Kids" => vec![Object::Reference(page_id)], "Count" => 1 }.into());
    doc.objects.insert(catalog_id, dictionary! { "Type" => "Catalog", "Pages" => pages_id }.into());
    doc.trailer.set("Root", catalog_id);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

fn duplicate_rgb_pdf(width: usize, height: usize, pixels: &[u8]) -> Vec<u8> {
    assert_eq!(pixels.len(), width * height * 3);
    let mut doc = Document::with_version("1.7");
    let pages_id = doc.new_object_id();
    let page_id = doc.new_object_id();
    let first_image_id = doc.new_object_id();
    let second_image_id = doc.new_object_id();
    let content_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();
    let mut image_dict = Dictionary::new();
    image_dict.set("Type", Object::Name(b"XObject".to_vec()));
    image_dict.set("Subtype", Object::Name(b"Image".to_vec()));
    image_dict.set("Width", Object::Integer(width as i64));
    image_dict.set("Height", Object::Integer(height as i64));
    image_dict.set("ColorSpace", Object::Name(b"DeviceRGB".to_vec()));
    image_dict.set("BitsPerComponent", Object::Integer(8));
    let mut first = Stream::new(image_dict.clone(), pixels.to_vec());
    first.compress().unwrap();
    let mut second = Stream::new(image_dict, pixels.to_vec());
    second.compress().unwrap();
    doc.objects.insert(first_image_id, Object::Stream(first));
    doc.objects.insert(second_image_id, Object::Stream(second));
    doc.objects.insert(content_id, Stream::new(
        Dictionary::new(), b"q 100 0 0 100 0 0 cm /Im0 Do /Im1 Do Q\n".to_vec(),
    ).into());
    let mut xobjects = Dictionary::new();
    xobjects.set("Im0", Object::Reference(first_image_id));
    xobjects.set("Im1", Object::Reference(second_image_id));
    doc.objects.insert(page_id, dictionary! {
        "Type" => "Page", "Parent" => pages_id,
        "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
        "Resources" => dictionary! { "XObject" => xobjects },
        "Contents" => content_id,
    }.into());
    doc.objects.insert(pages_id, dictionary! { "Type" => "Pages", "Kids" => vec![Object::Reference(page_id)], "Count" => 1 }.into());
    doc.objects.insert(catalog_id, dictionary! { "Type" => "Catalog", "Pages" => pages_id }.into());
    doc.trailer.set("Root", catalog_id);
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).unwrap();
    bytes
}

fn default_image_policy() -> ImageOptimization {
    let job = json!({"contractVersion": 0, "operation": "render", "html": "<p>policy</p>"});
    let Job::Render(render) = validate_job(&job).unwrap() else { panic!("expected render job") };
    render.image_optimization
}

fn image_streams(bytes: &[u8]) -> Vec<(Document, (u32, u16))> {
    let doc = Document::load_mem(bytes).unwrap();
    let ids = doc.objects.iter().filter_map(|(id, object)| {
        let stream = object.as_stream().ok()?;
        (stream.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Image").then_some(*id)
    }).collect::<Vec<_>>();
    ids.into_iter().map(|id| (doc.clone(), id)).collect()
}

fn smooth_pixels(width: usize, height: usize) -> Vec<u8> {
    let mut pixels = Vec::with_capacity(width * height * 3);
    for y in 0..height { for x in 0..width {
        pixels.extend_from_slice(&[x as u8, y as u8, ((x + y) / 2) as u8]);
    }}
    pixels
}

fn large_photo_pixels(width: usize, height: usize) -> Vec<u8> {
    let mut random = 0x4d59_5df4_d0f3_3173_u64;
    let mut pixels = Vec::with_capacity(width * height * 3);
    for y in 0..height {
        for x in 0..width {
            random ^= random << 13;
            random ^= random >> 7;
            random ^= random << 17;
            let noise = (random % 3) as i16 - 1;
            random ^= random << 13;
            random ^= random >> 7;
            random ^= random << 17;
            let green_noise = (random % 3) as i16 - 1;
            random ^= random << 13;
            random ^= random >> 7;
            random ^= random << 17;
            let blue_noise = (random % 3) as i16 - 1;
            pixels.extend_from_slice(&[
                (28 + x as i16 + (y / 2) as i16 + noise).rem_euclid(256) as u8,
                (74 + (x / 2) as i16 + y as i16 + green_noise).rem_euclid(256) as u8,
                (126 + (x / 3) as i16 + (y / 2) as i16 + blue_noise).rem_euclid(256) as u8,
            ]);
        }
    }
    pixels
}

fn decoded_psnr(source: &[u8], decoded: &[u8]) -> f64 {
    assert_eq!(source.len(), decoded.len());
    let mean_squared_error = source
        .iter()
        .zip(decoded)
        .map(|(before, after)| (f64::from(*before) - f64::from(*after)).powi(2))
        .sum::<f64>()
        / source.len() as f64;
    if mean_squared_error == 0.0 {
        return f64::INFINITY;
    }
    10.0 * (255_f64.powi(2) / mean_squared_error).log10()
}

#[test]
fn none_and_lossless_never_reencode_eligible_rgb_images() {
    let pixels = smooth_pixels(256, 192);
    let source = rgb_pdf(256, 192, &pixels, true);

    let none = policy_merge(&source, "none", None);
    assert_eq!(none, source, "none leaves the PDF byte-identical");
    let lossless = policy_merge(&source, "lossless", None);
    assert_eq!(lossless, source, "lossless uses no lossy image rewrite");
    assert_eq!(inspect(&lossless, "image-policy-test").unwrap().pages, 1);
    let images = image_streams(&lossless);
    assert_eq!(images.len(), 1);
    let image = images[0].0.get_object(images[0].1).unwrap().as_stream().unwrap();
    assert_ne!(image.dict.get(b"Filter").and_then(Object::as_name).ok(), Some(b"DCTDecode" as &[u8]));
    assert_eq!(image.decompressed_content().unwrap(), pixels);
}

#[test]
fn default_and_lossless_deduplicate_only_identical_images_when_the_pdf_shrinks() {
    let pixels = smooth_pixels(64, 48);
    let source = duplicate_rgb_pdf(64, 48, &pixels);
    let default = optimize_rendered_pdf_with_policy(&source, &default_image_policy(), "image-policy-test").unwrap();
    let lossless = policy_merge(&source, "lossless", None);
    assert_eq!(default, lossless);
    assert!(lossless.len() < source.len(), "only a smaller whole PDF is accepted");
    assert_eq!(inspect(&lossless, "image-policy-test").unwrap().pages, 1);
    assert_eq!(image_streams(&source).len(), 2);
    let images = image_streams(&lossless);
    assert_eq!(images.len(), 1, "byte-identical image XObjects share the one retained stream");
    let stream = images[0].0.get_object(images[0].1).unwrap().as_stream().unwrap();
    assert_eq!(stream.decompressed_content().unwrap(), pixels);

    let page = images[0].0.get_pages().values().next().copied().unwrap();
    let resources = images[0].0.get_object(page).unwrap().as_dict().unwrap()
        .get_deref(b"Resources", &images[0].0).unwrap().as_dict().unwrap();
    let xobjects = resources.get_deref(b"XObject", &images[0].0).unwrap().as_dict().unwrap();
    let first = xobjects.get(b"Im0").unwrap().as_reference().unwrap();
    let second = xobjects.get(b"Im1").unwrap().as_reference().unwrap();
    assert_eq!(first, second, "both content-stream resource names still resolve");

    let small_unique = rgb_pdf(64, 48, &pixels, true);
    assert_eq!(policy_merge(&small_unique, "lossless", None), small_unique,
        "a unique image with no dedup opportunity preserves exact source bytes");
}

#[test]
fn lossy_policy_uses_requested_quality_and_is_deterministic() {
    let pixels = smooth_pixels(256, 192);
    let source = rgb_pdf(256, 192, &pixels, true);
    let mut outputs = Vec::new();
    for quality in [1, 50, 95, 100] {
        let first = policy_merge(&source, "lossy", Some(quality));
        let second = policy_merge(&source, "lossy", Some(quality));
        assert_eq!(first, second, "quality {quality} is deterministic");
        outputs.push(first);
    }
    assert!(
        outputs.iter().all(|output| output == &source || output.len() < source.len()),
        "each policy either commits a smaller whole PDF or preserves the original"
    );
    assert_eq!(outputs[0], source, "quality 1 below the fidelity threshold falls back to original bytes");
    assert_ne!(outputs[0], outputs[3], "quality 1 and 100 use distinct candidates");
    assert_ne!(outputs[1], outputs[2], "quality 50 and 95 use distinct candidates");
    assert_ne!(outputs[2], outputs[3], "quality 95 and 100 use distinct candidates");
}

#[test]
fn legacy_optimizer_keeps_its_quality_98_intent_for_existing_callers() {
    let pixels = smooth_pixels(256, 192);
    let source = rgb_pdf(256, 192, &pixels, true);
    let legacy = optimize_rendered_pdf(&source, "image-policy-test").unwrap();
    let quality_98 = policy_merge(&source, "lossy", Some(98));
    let expected = policy_merge(&quality_98, "lossless", None);
    assert_eq!(legacy, expected);
    assert!(legacy.len() <= source.len());
}

#[test]
fn accepted_lossy_candidate_reports_its_measured_psnr() {
    let pixels = smooth_pixels(256, 192);
    let source = rgb_pdf(256, 192, &pixels, true);
    let mut doc = Document::load_mem(&source).unwrap();
    let result = yampdf::pdf::image_dedup_service::reencode_rgb_image_xobjects_at_quality_before(
        &mut doc, 95, None,
    );
    assert_eq!(result.images_encoded, 1);
    let fidelity = result.fidelity.iter().find(|item| item.accepted).expect("accepted image has a fidelity result");
    assert!(fidelity.psnr_db.unwrap() >= 40.0);
    assert_eq!((fidelity.width, fidelity.height), (256, 192));
}

#[test]
fn large_synthetic_rgb_image_keeps_exact_dimensions_and_independent_fidelity() {
    let (width, height) = (2_400, 1_600);
    let pixels = large_photo_pixels(width, height);
    let source = rgb_pdf(width, height, &pixels, true);
    let output = policy_merge(&source, "lossy", Some(98));
    let original_image = image_streams(&source);
    assert_eq!(original_image.len(), 1);
    assert_eq!(
        original_image[0]
            .0
            .get_object(original_image[0].1)
            .unwrap()
            .as_stream()
            .unwrap()
            .dict
            .get(b"Filter")
            .and_then(Object::as_name)
            .ok(),
        Some(b"FlateDecode" as &[u8]),
        "the fixture exercises the Flate-to-JPEG optimizer path"
    );
    assert!(
        output.len() < source.len(),
        "only a strictly smaller whole PDF is accepted"
    );

    let document = Document::load_mem(&output).expect("load optimized PDF");
    let (image_id, image) = document
        .objects
        .iter()
        .find_map(|(id, object)| {
            let image = object.as_stream().ok()?;
            (image.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Image")
                .then_some((*id, image))
        })
        .expect("one embedded image");
    assert_eq!(
        image.dict.get(b"Width").and_then(Object::as_i64).ok(),
        Some(width as i64)
    );
    assert_eq!(
        image.dict.get(b"Height").and_then(Object::as_i64).ok(),
        Some(height as i64)
    );
    assert_eq!(
        image.dict.get(b"Filter").and_then(Object::as_name).ok(),
        Some(b"DCTDecode" as &[u8])
    );
    let mut decoder = jpeg_decoder::Decoder::new(&image.content[..]);
    let decoded = decoder.decode().expect("independently decode embedded JPEG");
    let info = decoder.info().expect("read embedded JPEG dimensions");
    assert_eq!((usize::from(info.width), usize::from(info.height)), (width, height));
    assert_eq!(info.pixel_format, jpeg_decoder::PixelFormat::RGB24);
    let psnr = decoded_psnr(&pixels, &decoded);
    assert!(psnr >= 40.0, "independent RGB decode must meet 40 dB, got {psnr:.2}");
    eprintln!("large RGB PDF: {} → {} bytes; independent RGB PSNR {psnr:.2} dB", source.len(), output.len());
    assert!(document.get_object(image_id).is_ok());
}

#[test]
fn equal_or_larger_lossy_candidate_falls_back_to_original_bytes() {
    let source = rgb_pdf(2, 2, &[255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255], false);
    assert_eq!(policy_merge(&source, "none", None), source);
    assert_eq!(policy_merge(&source, "lossless", None), source);
    let output = policy_merge(&source, "lossy", Some(100));
    assert_eq!(output, source, "an equal or larger candidate is not committed");
}

#[test]
fn xobject_budget_refuses_lossy_work_as_a_whole_pdf() {
    let pixels = smooth_pixels(256, 192);
    let mut doc = Document::load_mem(&rgb_pdf(256, 192, &pixels, true)).unwrap();
    let template = doc.objects.values().find_map(|object| {
        let stream = object.as_stream().ok()?;
        (stream.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Image").then_some(stream.clone())
    }).unwrap();
    for _ in 0..256 {
        let id = doc.new_object_id();
        doc.objects.insert(id, Object::Stream(template.clone()));
    }
    let mut source = Vec::new();
    doc.save_to(&mut source).unwrap();
    let output = policy_merge(&source, "lossy", Some(50));
    assert_eq!(output, source, "optimizer refuses the complete candidate at the XObject limit");
}

#[test]
fn decoded_pixel_budget_falls_back_before_raster_decompression() {
    let mut doc = Document::load_mem(&rgb_pdf(2, 2, &[16; 12], true)).unwrap();
    let stream = doc.objects.values_mut().find_map(|object| {
        let stream = object.as_stream_mut().ok()?;
        (stream.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Image").then_some(stream)
    }).unwrap();
    stream.dict.set("Width", Object::Integer(9_000));
    stream.dict.set("Height", Object::Integer(9_000));
    let mut source = Vec::new();
    doc.save_to(&mut source).unwrap();

    let output = policy_merge(&source, "lossy", Some(95));
    assert_eq!(output, source, "optimizer refuses the complete candidate before allocating an oversized raster");
}

#[test]
fn expired_deadline_stops_before_decoding_or_mutating_any_image() {
    let pixels = smooth_pixels(256, 192);
    let source = rgb_pdf(256, 192, &pixels, true);
    let mut doc = Document::load_mem(&source).unwrap();
    let result = yampdf::pdf::image_dedup_service::reencode_rgb_image_xobjects_at_quality_before(
        &mut doc, 50, Some(Instant::now()),
    );
    assert!(result.deadline_exceeded);
    assert_eq!(result.images_encoded, 0);
    let image = doc.objects.values().find_map(|object| {
        let stream = object.as_stream().ok()?;
        (stream.dict.get(b"Subtype").ok()?.as_name().ok()? == b"Image").then_some(stream)
    }).unwrap();
    assert_ne!(image.dict.get(b"Filter").and_then(Object::as_name).ok(), Some(b"DCTDecode" as &[u8]));
}
