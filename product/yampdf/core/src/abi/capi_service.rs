//! C ABI boundary — the universal adapter surface (ADR-005). One function
//! takes a neutral job JSON and returns either PDF bytes or a stable error
//! diagnostic JSON. Memory ownership: every returned buffer is allocated by
//! the core and MUST be freed with yampdf_free. No panics cross the boundary.

use std::ffi::{c_char, CStr, CString};
use std::path::PathBuf;
use std::ptr;

use crate::contract::errors_constant::{YamPdfError, IO_ERROR};
use crate::engine::engine_service::ApprovedEngine;

/// Result codes for yampdf_render_json.
pub const YAMPDF_OK: i32 = 0;
pub const YAMPDF_ERR: i32 = 1;

/// Build a NUL-terminated C string that can never fail: an interior NUL is
/// replaced instead of panicking. A panic must never cross the FFI boundary.
fn c_string_lossy(s: &str) -> CString {
    match CString::new(s) {
        Ok(c) => c,
        Err(_) => CString::new(s.replace('\0', " "))
            .unwrap_or_else(|_| CString::new("error").expect("literal without NUL")),
    }
}

/// Render a neutral contract-v0 job (JSON, UTF-8, NUL-terminated).
///
/// If any output pointer is null, returns `YAMPDF_ERR` without reading the
/// inputs or writing to any output slot. No ownership changes hands.
///
/// With all outputs supplied, on success: *out_pdf / *out_len receive the PDF bytes (free with
/// yampdf_free), *out_json is NULL, returns YAMPDF_OK.
/// On failure: *out_json receives the stable diagnostic JSON (free with
/// yampdf_free), *out_pdf is NULL, *out_len is zero, returns YAMPDF_ERR.
///
/// `chrome_override` may be NULL (resolve the pinned engine) or an explicit
/// approved binary path. The planner accepts render, renderBatch, repeat
/// (count), and compose. A count repeat renders once and duplicates pages
/// in-process. The framed worker handles merge, split, inspect, and save.
///
/// # Safety
/// Non-null input pointers must reference readable NUL-terminated strings.
/// Non-null output pointers must be aligned, writable, and disjoint from one
/// another and from the inputs. Free returned buffers exactly once.
#[no_mangle]
pub unsafe extern "C" fn yampdf_render_json(
    job_json: *const c_char,
    chrome_override: *const c_char,
    out_pdf: *mut *mut u8,
    out_len: *mut usize,
    out_json: *mut *mut c_char,
) -> i32 {
    if out_pdf.is_null() || out_len.is_null() || out_json.is_null() {
        return YAMPDF_ERR;
    }
    let result = std::panic::catch_unwind(|| {
        if job_json.is_null() {
            return Err(YamPdfError::new(IO_ERROR, "render", "null argument"));
        }
        let json_str = CStr::from_ptr(job_json).to_str()
            .map_err(|_| YamPdfError::new(IO_ERROR, "render", "job json is not UTF-8"))?;
        let chrome = if chrome_override.is_null() {
            None
        } else {
            Some(CStr::from_ptr(chrome_override).to_str()
                .map_err(|_| YamPdfError::new(IO_ERROR, "render", "chrome path is not UTF-8"))?.to_string())
        };
        render_json_inner(json_str, chrome.as_deref())
    });
    match result {
        Ok(Ok(pdf)) => {
            let len = pdf.len();
            let boxed = pdf.into_boxed_slice();
            *out_pdf = Box::into_raw(boxed) as *mut u8;
            *out_len = len;
            *out_json = ptr::null_mut();
            YAMPDF_OK
        }
        Ok(Err(e)) => {
            *out_pdf = ptr::null_mut();
            *out_len = 0;
            *out_json = c_string_lossy(&e.to_json()).into_raw();
            YAMPDF_ERR
        }
        Err(_) => {
            *out_pdf = ptr::null_mut();
            *out_len = 0;
            *out_json = c_string_lossy(
                &YamPdfError::new(IO_ERROR, "render", "internal panic contained at the ABI boundary").to_json(),
            ).into_raw();
            YAMPDF_ERR
        }
    }
}

/// Free a buffer returned by yampdf_render_json (PDF bytes or JSON string).
/// # Safety
/// `p` must come from this library and be freed exactly once; `len` is the
/// PDF length (ignored for JSON strings, pass 0).
#[no_mangle]
pub unsafe extern "C" fn yampdf_free(p: *mut u8, len: usize) {
    if p.is_null() { return; }
    if len > 0 {
        drop(Box::from_raw(std::slice::from_raw_parts_mut(p, len)));
    } else {
        drop(CString::from_raw(p as *mut c_char));
    }
}

/// Library version (static string, do NOT free).
#[no_mangle]
pub extern "C" fn yampdf_version() -> *const c_char {
    concat!(env!("CARGO_PKG_VERSION"), "\0").as_ptr() as *const c_char
}

/// Safe inner implementation — delegates to the planner
/// (render / renderBatch / repeat-count / compose), same semantics as the
/// worker. The C ABI surface stays one function: job JSON in, PDF bytes out.
fn render_json_inner(json_str: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let opts = crate::render::planner_service::PlannerOptions {
        chrome: chrome.map(|c| ApprovedEngine::explicitly_approved(PathBuf::from(c))),
        recycle_every: None,
    };
    crate::render::planner_service::execute_json(json_str, &opts)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn c_string_lossy_never_fails() {
        // An interior NUL would make the C conversion fail; it is replaced
        // instead, because a panic must never cross the FFI boundary.
        assert_eq!(c_string_lossy("plain").to_bytes(), b"plain");
        assert_eq!(c_string_lossy("a\0b").to_bytes(), b"a b");
    }

    #[test]
    fn worker_only_operations_return_a_diagnostic_instead_of_pdf() {
        for operation in ["merge", "mergeFiles", "split", "inspect", "save"] {
            let job = CString::new(serde_json::json!({
                "contractVersion": 0,
                "operation": operation,
            }).to_string()).unwrap();
            let mut pdf = ptr::null_mut();
            let mut length = 0;
            let mut diagnostic = ptr::null_mut();
            let status = unsafe {
                yampdf_render_json(
                    job.as_ptr(), ptr::null(), &mut pdf, &mut length, &mut diagnostic,
                )
            };
            assert_eq!(status, YAMPDF_ERR);
            assert!(pdf.is_null());
            assert_eq!(length, 0);
            assert!(!diagnostic.is_null());
            let text = unsafe { CStr::from_ptr(diagnostic) }.to_bytes().to_vec();
            unsafe { yampdf_free(diagnostic.cast(), 0) };
            let json: serde_json::Value = serde_json::from_slice(&text).unwrap();
            assert_eq!(json["code"], "INVALID_INPUT");
            assert_eq!(json["operation"], "validate");
            assert!(json["message"].as_str().unwrap().ends_with(operation));
        }
    }
}
