use lopdf::{Dictionary, Document, Object, Stream};

use yampdf::pdf::image_dedup_service::reencode_rgb_image_xobjects;
use yampdf::pdf_service::{merge, repeat};

fn page_with_image(
    width: i64,
    height: i64,
    pixels: &[u8],
    color_profile: Option<&[u8]>,
    soft_mask_pixels: Option<&[u8]>,
    compressed: bool,
) -> Vec<u8> {
    let mut doc = Document::with_version("1.7");

    let soft_mask_id = soft_mask_pixels.map(|mask_pixels| {
        let id = doc.new_object_id();
        let mut mask = Dictionary::new();
        mask.set("Type", Object::Name(b"XObject".to_vec()));
        mask.set("Subtype", Object::Name(b"Image".to_vec()));
        mask.set("Width", Object::Integer(width));
        mask.set("Height", Object::Integer(height));
        mask.set("ColorSpace", Object::Name(b"DeviceGray".to_vec()));
        mask.set("BitsPerComponent", Object::Integer(8));
        mask.set("Length", Object::Integer(mask_pixels.len() as i64));
        doc.objects.insert(id, Object::Stream(Stream::new(mask, mask_pixels.to_vec())));
        id
    });

    let color_space = color_profile.map_or_else(
        || Object::Name(b"DeviceRGB".to_vec()),
        |profile| {
            let profile_id = doc.new_object_id();
            let mut profile_dict = Dictionary::new();
            profile_dict.set("N", Object::Integer(3));
            profile_dict.set("Alternate", Object::Name(b"DeviceRGB".to_vec()));
            profile_dict.set("Length", Object::Integer(profile.len() as i64));
            doc.objects.insert(profile_id, Object::Stream(Stream::new(profile_dict, profile.to_vec())));
            Object::Array(vec![
                Object::Name(b"ICCBased".to_vec()),
                Object::Reference(profile_id),
            ])
        },
    );

    let image_id = doc.new_object_id();
    let mut image = Dictionary::new();
    image.set("Type", Object::Name(b"XObject".to_vec()));
    image.set("Subtype", Object::Name(b"Image".to_vec()));
    image.set("Width", Object::Integer(width));
    image.set("Height", Object::Integer(height));
    image.set("ColorSpace", color_space);
    image.set("BitsPerComponent", Object::Integer(8));
    image.set("Length", Object::Integer(pixels.len() as i64));
    if let Some(id) = soft_mask_id {
        image.set("SMask", Object::Reference(id));
    }
    let mut image_stream = Stream::new(image, pixels.to_vec());
    if compressed {
        image_stream.compress().expect("compress image fixture");
    }
    doc.objects.insert(image_id, Object::Stream(image_stream));

    let content = b"q 20 0 0 20 10 10 cm /Im0 Do Q\n".to_vec();
    let content_id = doc.new_object_id();
    let mut content_dict = Dictionary::new();
    content_dict.set("Length", Object::Integer(content.len() as i64));
    doc.objects.insert(content_id, Object::Stream(Stream::new(content_dict, content)));

    let pages_id = doc.new_object_id();
    let page_id = doc.new_object_id();
    let mut resources = Dictionary::new();
    resources.set("XObject", Object::Dictionary(Dictionary::from_iter([
        ("Im0", Object::Reference(image_id)),
    ])));
    let mut page = Dictionary::new();
    page.set("Type", Object::Name(b"Page".to_vec()));
    page.set("Parent", Object::Reference(pages_id));
    page.set("MediaBox", Object::Array(vec![
        Object::Integer(0),
        Object::Integer(0),
        Object::Integer(200),
        Object::Integer(100),
    ]));
    page.set("Resources", Object::Dictionary(resources));
    page.set("Contents", Object::Reference(content_id));
    doc.objects.insert(page_id, Object::Dictionary(page));

    let mut pages = Dictionary::new();
    pages.set("Type", Object::Name(b"Pages".to_vec()));
    pages.set("Kids", Object::Array(vec![Object::Reference(page_id)]));
    pages.set("Count", Object::Integer(1));
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.new_object_id();
    doc.objects.insert(catalog_id, Object::Dictionary(Dictionary::from_iter([
        ("Type", Object::Name(b"Catalog".to_vec())),
        ("Pages", Object::Reference(pages_id)),
    ])));
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).expect("save source PDF");
    bytes
}

fn image_xobjects(doc: &Document) -> Vec<(u32, u16)> {
    doc.objects
        .iter()
        .filter(|(_, object)| {
            object
                .as_stream()
                .ok()
                .and_then(|stream| stream.dict.get(b"Subtype").ok())
                .and_then(|subtype| subtype.as_name().ok())
                == Some(b"Image" as &[u8])
        })
        .map(|(id, _)| *id)
        .collect()
}

fn page_image_ids(doc: &Document) -> Vec<(u32, u16)> {
    doc.get_pages()
        .values()
        .map(|page_id| {
            doc.get_object(*page_id)
                .and_then(Object::as_dict)
                .and_then(|page| page.get(b"Resources"))
                .and_then(Object::as_dict)
                .and_then(|resources| resources.get(b"XObject"))
                .and_then(Object::as_dict)
                .and_then(|xobjects| xobjects.get(b"Im0"))
                .and_then(Object::as_reference)
                .expect("page image reference")
        })
        .collect()
}

fn decoded_pixels(doc: &Document, id: (u32, u16)) -> Vec<u8> {
    doc.get_object(id)
        .and_then(Object::as_stream)
        .expect("image stream")
        .decompressed_content()
        .expect("decode image stream")
}

fn peak_signal_to_noise_ratio(left: &[u8], right: &[u8]) -> f64 {
    assert_eq!(left.len(), right.len());
    let squared_error = left
        .iter()
        .zip(right)
        .map(|(left, right)| (f64::from(*left) - f64::from(*right)).powi(2))
        .sum::<f64>();
    let mean_squared_error = squared_error / left.len() as f64;
    if mean_squared_error == 0.0 {
        return f64::INFINITY;
    }
    10.0 * (255_f64.powi(2) / mean_squared_error).log10()
}

#[test]
fn merge_keeps_one_exact_image_xobject_for_repeated_pixels() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let first = page_with_image(2, 2, &pixels, None, None, false);
    let second = page_with_image(2, 2, &pixels, None, None, false);

    let merged = merge(&[first, second], "merge").expect("merge identical image PDFs");
    let doc = Document::load_mem(&merged).expect("load merged PDF");
    let image_ids = image_xobjects(&doc);
    let page_ids = page_image_ids(&doc);

    assert_eq!(image_ids.len(), 1);
    assert_eq!(page_ids, vec![image_ids[0]; 2]);
    assert_eq!(decoded_pixels(&doc, image_ids[0]), pixels);
}

#[test]
fn structural_pdf_operations_keep_eligible_images_lossless() {
    let pixels = (0..128 * 128 * 3)
        .map(|offset| ((offset * 37 + offset / 251) % 256) as u8)
        .collect::<Vec<_>>();
    let source = page_with_image(128, 128, &pixels, None, None, true);

    for output in [
        merge(&[source.clone(), source.clone()], "merge"),
        repeat(&source, 2, "repeat"),
    ] {
        let output = output.expect("structural PDF output");
        let doc = Document::load_mem(&output).expect("load structural PDF");
        let image_id = image_xobjects(&doc)[0];
        let image = doc.get_object(image_id).and_then(Object::as_stream).expect("image stream");
        assert_eq!(image.dict.get(b"Filter").and_then(Object::as_name).ok(), Some(b"FlateDecode" as &[u8]));
        assert_eq!(decoded_pixels(&doc, image_id), pixels);
    }
}

#[test]
fn separate_equivalent_icc_profiles_deduplicate_as_one_image_graph() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let profile = b"identical synthetic icc profile";
    let first = page_with_image(2, 2, &pixels, Some(profile), None, false);
    let second = page_with_image(2, 2, &pixels, Some(profile), None, false);

    let merged = merge(&[first, second], "merge").expect("merge ICC image PDFs");
    let doc = Document::load_mem(&merged).expect("load merged PDF");

    assert_eq!(image_xobjects(&doc).len(), 1);
    assert_eq!(page_image_ids(&doc).into_iter().collect::<std::collections::HashSet<_>>().len(), 1);
}

#[test]
fn distinct_icc_profiles_are_not_deduplicated() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let first = page_with_image(2, 2, &pixels, Some(b"profile-a"), None, false);
    let second = page_with_image(2, 2, &pixels, Some(b"profile-b"), None, false);

    let merged = merge(&[first, second], "merge").expect("merge distinct ICC PDFs");
    let doc = Document::load_mem(&merged).expect("load merged PDF");

    assert_eq!(image_xobjects(&doc).len(), 2);
    assert_eq!(page_image_ids(&doc).into_iter().collect::<std::collections::HashSet<_>>().len(), 2);
}

#[test]
fn equal_pixels_with_distinct_filters_stay_distinct() {
    let pixels = std::iter::repeat([12_u8, 34, 56])
        .take(1024)
        .flatten()
        .collect::<Vec<_>>();
    let first = page_with_image(32, 32, &pixels, None, None, false);
    let second = page_with_image(32, 32, &pixels, None, None, true);

    let merged = merge(&[first, second], "merge").expect("merge filtered image PDFs");
    let doc = Document::load_mem(&merged).expect("load merged PDF");
    let images = image_xobjects(&doc);

    assert_eq!(images.len(), 2);
    assert!(images.iter().all(|id| decoded_pixels(&doc, *id) == pixels));
}

#[test]
fn equivalent_soft_masks_deduplicate_with_their_main_images() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let mask = [0, 64, 128, 255];
    let first = page_with_image(2, 2, &pixels, None, Some(&mask), false);
    let second = page_with_image(2, 2, &pixels, None, Some(&mask), false);

    let merged = merge(&[first, second], "merge").expect("merge soft-mask PDFs");
    let doc = Document::load_mem(&merged).expect("load merged PDF");
    let page_ids = page_image_ids(&doc);

    assert_eq!(image_xobjects(&doc).len(), 2);
    assert_eq!(page_ids[0], page_ids[1]);
    let image = doc.get_object(page_ids[0]).and_then(Object::as_stream).expect("main image");
    let mask_id = image.dict.get(b"SMask").and_then(Object::as_reference).expect("soft mask reference");
    assert_eq!(decoded_pixels(&doc, mask_id), mask);
}

#[test]
fn distinct_soft_masks_keep_their_main_images_distinct() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let first = page_with_image(2, 2, &pixels, None, Some(&[0, 0, 0, 0]), false);
    let second = page_with_image(2, 2, &pixels, None, Some(&[255, 255, 255, 255]), false);

    let merged = merge(&[first, second], "merge").expect("merge distinct soft-mask PDFs");
    let doc = Document::load_mem(&merged).expect("load merged PDF");

    assert_eq!(image_xobjects(&doc).len(), 4);
    assert_ne!(page_image_ids(&doc)[0], page_image_ids(&doc)[1]);
}

#[test]
fn repeat_keeps_one_pixel_identical_image_for_every_page() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let source = page_with_image(2, 2, &pixels, None, None, false);

    let repeated = repeat(&source, 64, "repeat").expect("repeat image PDF");
    let doc = Document::load_mem(&repeated).expect("load repeated PDF");
    let images = image_xobjects(&doc);
    let pages = page_image_ids(&doc);

    assert_eq!(images.len(), 1);
    assert_eq!(pages.len(), 64);
    assert!(pages.iter().all(|id| *id == images[0]));
    assert_eq!(decoded_pixels(&doc, images[0]), pixels);
}

#[test]
fn reencodes_large_rgb_flate_images_as_smaller_dct_streams() {
    let width = 256;
    let height = 192;
    let mut random = 0x4d59_5df4_d0f3_3173_u64;
    let pixels = (0..height * width)
        .flat_map(|offset| {
            let x = offset % width;
            let y = offset / width;
            random ^= random << 13;
            random ^= random >> 7;
            random ^= random << 17;
            let noise = (random % 15) as usize;
            [
                ((28 + x + y / 2 + noise) % 256) as u8,
                ((74 + x / 2 + y + noise / 2) % 256) as u8,
                ((126 + x / 3 + y / 2 + noise) % 256) as u8,
            ]
        })
        .collect::<Vec<_>>();
    let profile = b"synthetic rgb profile";
    let source = page_with_image(width as i64, height as i64, &pixels, Some(profile), None, true);
    let mut doc = Document::load_mem(&source).expect("load source PDF");
    let image_id = image_xobjects(&doc)[0];
    let original_reference = page_image_ids(&doc)[0];

    let result = reencode_rgb_image_xobjects(&mut doc);

    assert_eq!(result.images_before, 1);
    assert_eq!(result.images_encoded, 1);
    assert!(result.bytes_after < result.bytes_before);
    let image = doc.get_object(image_id).and_then(Object::as_stream).expect("optimized image");
    assert_eq!(image.dict.get(b"Width").and_then(Object::as_i64).ok(), Some(width as i64));
    assert_eq!(image.dict.get(b"Height").and_then(Object::as_i64).ok(), Some(height as i64));
    assert_eq!(image.dict.get(b"Filter").and_then(Object::as_name).ok(), Some(b"DCTDecode" as &[u8]));
    assert!(matches!(image.dict.get(b"ColorSpace"), Ok(Object::Array(_))));
    assert!(image.content.starts_with(&[0xff, 0xd8]));
    let mut decoder = jpeg_decoder::Decoder::new(&image.content[..]);
    let decoded = decoder.decode().expect("decode optimized JPEG");
    let info = decoder.info().expect("JPEG dimensions");
    assert_eq!((info.width, info.height), (width as u16, height as u16));
    assert_eq!(info.pixel_format, jpeg_decoder::PixelFormat::RGB24);
    let psnr = peak_signal_to_noise_ratio(&pixels, &decoded);
    assert!(psnr >= 40.0, "optimized JPEG PSNR was {psnr:.2} dB");
    assert_eq!(page_image_ids(&doc)[0], original_reference);
}

#[test]
fn oversized_declared_images_are_not_decompressed() {
    let pixels = vec![127; 64 * 64 * 3];
    let source = page_with_image(64, 64, &pixels, None, None, true);
    let mut doc = Document::load_mem(&source).expect("load source PDF");
    let image_id = image_xobjects(&doc)[0];
    let original = doc
        .get_object(image_id)
        .and_then(Object::as_stream)
        .expect("image stream")
        .content
        .clone();
    let image = doc
        .get_object_mut(image_id)
        .and_then(Object::as_stream_mut)
        .expect("mutable image stream");
    image.dict.set("Width", Object::Integer(65535));
    image.dict.set("Height", Object::Integer(65535));

    let result = reencode_rgb_image_xobjects(&mut doc);

    assert_eq!(result.images_encoded, 0);
    assert_eq!(result.bytes_after, 0);
    assert_eq!(
        doc.get_object(image_id).and_then(Object::as_stream).expect("image stream").content,
        original,
    );
}

#[test]
fn images_with_decode_parameters_are_not_reencoded() {
    let pixels = vec![63; 64 * 64 * 3];
    let source = page_with_image(64, 64, &pixels, None, None, true);
    let mut doc = Document::load_mem(&source).expect("load source PDF");
    let image_id = image_xobjects(&doc)[0];
    let image = doc
        .get_object_mut(image_id)
        .and_then(Object::as_stream_mut)
        .expect("mutable image stream");
    image.dict.set("DecodeParms", Object::Dictionary(Dictionary::from_iter([
        ("Predictor", Object::Integer(2)),
        ("Columns", Object::Integer(64)),
        ("Colors", Object::Integer(3)),
        ("BitsPerComponent", Object::Integer(8)),
    ])));
    let original = image.content.clone();

    let result = reencode_rgb_image_xobjects(&mut doc);

    assert_eq!(result.images_encoded, 0);
    assert_eq!(
        doc.get_object(image_id).and_then(Object::as_stream).expect("image stream").content,
        original,
    );
}

#[test]
fn images_with_soft_masks_are_not_lossily_reencoded() {
    let pixels = [
        255, 0, 0, 0, 255, 0,
        0, 0, 255, 255, 255, 255,
    ];
    let source = page_with_image(2, 2, &pixels, None, Some(&[0, 64, 128, 255]), true);
    let mut doc = Document::load_mem(&source).expect("load source PDF");
    let image_id = page_image_ids(&doc)[0];
    let original = doc
        .get_object(image_id)
        .and_then(Object::as_stream)
        .expect("masked image")
        .content
        .clone();

    let result = reencode_rgb_image_xobjects(&mut doc);

    assert_eq!(result.images_encoded, 0);
    let image = doc.get_object(image_id).and_then(Object::as_stream).expect("masked image");
    assert_eq!(image.content, original);
    assert!(image.dict.get(b"SMask").and_then(Object::as_reference).is_ok());
}
