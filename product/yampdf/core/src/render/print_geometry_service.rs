//! Chromium rounds CSS paper dimensions to whole points before writing a
//! second, device-quantized MediaBox. A sheet can lose more than half a
//! point even though the page layout and the content are correct.

use crate::contract::job_contract::sheet_to_pt;
use crate::pdf::pdf_service::walk_page_ancestors_checked;
use lopdf::{Document, Object};
use serde_json::{json, Value};

// Ask Chromium for the parsed size. Do not try to evaluate cascade,
// conditions, imports, named pages or selectors on the host. A stylesheet
// that cannot be read also leaves the original print untouched.
pub(super) const STATIC_PAGE_SIZE: &str = r#"(() => {
    let size;
    let budget = 4096;
    for (const sheet of document.styleSheets) {
        if (sheet.disabled) continue;
        if (--budget < 0 || sheet.media.length) return null;
        for (const rule of sheet.cssRules) {
            if (--budget < 0 || rule instanceof CSSImportRule || rule.cssRules?.length) return null;
            if (!(rule instanceof CSSPageRule)) continue;
            if (rule.selectorText) return null;
            if (!rule.style.size) continue;
            if (size || rule.style.size.length > 128) return null;
            size = rule.style.size;
        }
    }
    return size;
})()"#;

pub(super) fn restore_sheet(pdf: &[u8], size: &Value) -> Option<Vec<u8>> {
    let lengths: Vec<_> = size.as_str()?.split_ascii_whitespace().collect();
    let [width, height] = lengths.as_slice() else { return None };
    let expected = sheet_to_pt(&json!([width, height])).ok()?;
    let mut document = Document::load_mem(pdf).ok()?;
    let pages = document.get_pages();
    let mut previous = None;
    for id in pages.values() {
        // A leaf MediaBox can still be constrained by its page tree. If
        // ancestry is malformed, keep the original print unchanged.
        let constrained = walk_page_ancestors_checked(&document, *id, |_, node| {
            [b"CropBox".as_slice(), b"TrimBox", b"BleedBox", b"ArtBox", b"Rotate", b"UserUnit"]
                .iter().any(|key| node.has(key)).then_some(())
        }).ok()?;
        if constrained.is_some() {
            return None;
        }
        let page = document.get_dictionary_mut(*id).ok()?;
        let media = page.get_mut(b"MediaBox").ok()?.as_array_mut().ok()?;
        let [x, y, w, h] = media.as_mut_slice() else { return None };
        if x.as_float_f64().ok()? != 0.0 || y.as_float_f64().ok()? != 0.0 {
            return None;
        }
        let actual = [w.as_float_f64().ok()?, h.as_float_f64().ok()?];
        if previous.replace(actual).is_some_and(|first| first != actual) {
            return None;
        }
        // Only restore lost paper beyond nearest-point rounding, bounded
        // by one CSS pixel. Never crop, scale or move marks on the page.
        let mut expanded = false;
        for (index, edge) in [w, h].into_iter().enumerate() {
            let deficit = expected[index] - actual[index];
            if deficit.abs() > 72.0 / 96.0 { return None; }
            if deficit > 0.5 {
                *edge = Object::Real(expected[index]);
                expanded = true;
            }
        }
        if !expanded { return None; }
    }
    previous?;
    let mut result = Vec::with_capacity(pdf.len());
    document.save_to(&mut result).ok()?;
    Some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{dictionary, Dictionary};

    fn sheet_with_parent(mut parent: Dictionary, malformed: bool) -> Vec<u8> {
        let mut document = Document::with_version("1.7");
        let pages = document.new_object_id();
        let page = document.add_object(dictionary! {
            "Type" => "Page", "Parent" => pages,
            "MediaBox" => vec![0.into(), 0.into(), Object::Real(71.4), 144.into()],
        });
        parent.set("Type", "Pages");
        parent.set("Count", 1);
        parent.set("Kids", vec![page.into()]);
        if malformed {
            parent.set("Parent", pages);
        }
        document.objects.insert(pages, parent.into());
        let root = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages });
        document.trailer.set("Root", root);
        let mut pdf = Vec::new();
        document.save_to(&mut pdf).unwrap();
        pdf
    }

    #[test]
    fn corrects_only_unconstrained_sheet_extents() {
        let size = json!("25.4mm 50.8mm");
        let corrected = restore_sheet(&sheet_with_parent(dictionary! {}, false), &size).unwrap();
        let document = Document::load_mem(&corrected).unwrap();
        let page = document.get_dictionary(document.get_pages()[&1]).unwrap();
        let media = page.get(b"MediaBox").unwrap().as_array().unwrap();
        assert!((media[2].as_float_f64().unwrap() - 72.0).abs() < 0.001);
        let crop = dictionary! { "CropBox" => vec![0.into(), 0.into(), 65.into(), 130.into()] };
        assert!(restore_sheet(&sheet_with_parent(crop, false), &size).is_none());
        let rotated = dictionary! { "Rotate" => 90 };
        assert!(restore_sheet(&sheet_with_parent(rotated, false), &size).is_none());
        assert!(restore_sheet(&sheet_with_parent(dictionary! {}, true), &size).is_none());
    }
}
