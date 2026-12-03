//! C ABI boundary — the universal adapter surface (ADR-005). One function
//! takes a neutral job JSON and returns either PDF bytes or a stable error
//! diagnostic JSON. Memory ownership: every returned buffer is allocated by
//! the core and MUST be freed with yampdf_free. No panics cross the boundary.

use std::ffi::{c_char, CStr, CString};
use std::ptr;

use serde_json::Value;

use crate::errors_constant::{YamPdfError, IO_ERROR};
use crate::job_contract::{validate_job, Job};
use crate::render_service::{render_options, stage_html, RenderSession};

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

/// Safe inner implementation: validate → stage → session → render → cleanup.
fn render_json_inner(json_str: &str, chrome: Option<&str>) -> Result<Vec<u8>, YamPdfError> {
    let input: Value = serde_json::from_str(json_str)
        .map_err(|e| YamPdfError::new(crate::errors_constant::INVALID_INPUT, "render", format!("bad job json: {e}")))?;
    let job = validate_job(&input)?;
    // S10 vertical slice: render / renderBatch / repeat-count source render.
    // Batch concatenation stays on the proven qpdf backend host-side (same
    // split of responsibilities as the TS oracle: the core renders, the PDF
    // backend concatenates without a browser).
    let docs: Vec<crate::job_contract::RenderJob> = match job {
        Job::Render(r) => vec![r],
        Job::Batch(mut b) => {
            if b.len() != 1 {
                return Err(YamPdfError::new(
                    crate::errors_constant::UNSUPPORTED_CAPABILITY,
                    "renderBatch",
                    "multi-document concatenation stays on the PDF backend in S10; render documents individually",
                ));
            }
            vec![b.remove(0)]
        }
        Job::RepeatCount { source, .. } => vec![source],
    };
    let staging = crate::render_service::staging_dir()?;
    let mut session: Option<RenderSession> = None;
    let mut out: Option<Vec<u8>> = None;
    let result = (|| -> Result<(), YamPdfError> {
        for doc in &docs {
            let html_path = stage_html(doc, &staging)?;
            if session.is_none() {
                session = Some(RenderSession::start(chrome, 30000)?);
            }
            let opts = render_options(doc)?;
            let pdf = session.as_mut().unwrap().render(&html_path, &opts)?;
            out = Some(pdf);
        }
        Ok(())
    })();
    if let Some(s) = session.as_mut() { s.close(); }
    let _ = std::fs::remove_dir_all(&staging);
    result?;
    out.ok_or_else(|| YamPdfError::new(IO_ERROR, "render", "no document rendered"))
}