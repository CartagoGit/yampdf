//! C ABI boundary — the universal adapter surface (ADR-005). One function
//! takes a neutral job JSON and returns either PDF bytes or a stable error
//! diagnostic JSON. Memory ownership: every returned buffer is allocated by
//! the core and MUST be freed with yampdf_free. No panics cross the boundary.

use std::ffi::{c_char, CStr, CString};
use std::ptr;

use crate::errors_constant::{YamPdfError, IO_ERROR};

/// Result codes for yampdf_render_json.
pub const YAMPDF_OK: i32 = 0;
pub const YAMPDF_ERR: i32 = 1;

/// Render a neutral contract-v0 job (JSON, UTF-8, NUL-terminated).
///
/// On success: *out_pdf / *out_len receive the PDF bytes (free with
/// yampdf_free), *out_json is NULL, returns YAMPDF_OK.
/// On failure: *out_json receives the stable diagnostic JSON (free with
/// yampdf_free), *out_pdf is NULL, returns YAMPDF_ERR.
///
/// `chrome_override` may be NULL (resolve the pinned engine) or an explicit
/// approved binary path. repeat-count renders ONCE and duplicates pages via
/// a minimal PDF concatenation performed host-side in S10 — the core returns
/// the single rendered PDF and the count in *out_json metadata? No: to keep
/// the ABI minimal, repeat-count is expanded here by rendering once and
/// returning the single PDF; adapters that need N-up concatenation call the
/// proven PDF backend (qpdf) exactly like the TS oracle does.
///
/// # Safety
/// `job_json` must be a valid NUL-terminated UTF-8 string; out pointers must
/// be valid for writes or NULL. Returned buffers must be freed exactly once.
#[no_mangle]
pub unsafe extern "C" fn yampdf_render_json(
    job_json: *const c_char,
    chrome_override: *const c_char,
    out_pdf: *mut *mut u8,
    out_len: *mut usize,
    out_json: *mut *mut c_char,
) -> i32 {
    let result = std::panic::catch_unwind(|| {
        if job_json.is_null() || out_pdf.is_null() || out_len.is_null() || out_json.is_null() {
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
            *out_json = CString::new(e.to_json()).unwrap().into_raw();
            YAMPDF_ERR
        }
        Err(_) => {
            *out_pdf = ptr::null_mut();
            *out_len = 0;
            *out_json = CString::new(
                YamPdfError::new(IO_ERROR, "render", "internal panic contained at the ABI boundary").to_json(),
            ).unwrap().into_raw();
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

/// Safe inner implementation — S11: delegates to the full Rust planner
/// (render / renderBatch / repeat-count / compose), same semantics as the
/// worker. The C ABI surface stays one function: job JSON in, PDF bytes out.
fn render_json_inner(json_str: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let opts = crate::planner_service::PlannerOptions {
        chrome: chrome.map(String::from),
        recycle_every: None,
    };
    crate::planner_service::execute_json(json_str, &opts)
}