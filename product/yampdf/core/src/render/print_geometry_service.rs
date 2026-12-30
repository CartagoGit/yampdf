//! Chromium rounds CSS paper dimensions to whole points before writing a
//! second, device-quantized MediaBox. A sheet can lose more than half a
//! point even though the page layout and the content are correct.

use crate::contract::job_contract::sheet_to_pt;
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
        let page = document.get_dictionary_mut(*id).ok()?;
        if [b"CropBox".as_slice(), b"TrimBox", b"BleedBox", b"ArtBox", b"Rotate", b"UserUnit"]
            .iter().any(|key| page.has(key)) {
            return None;
        }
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
