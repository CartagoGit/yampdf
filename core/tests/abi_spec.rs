//! The C ABI refuses a null out pointer WITHOUT dereferencing it.
//!
//! The error path writes to every out pointer, so it must never touch a
//! pointer that is NULL: the call is refused BEFORE anything is written.
//! A crash here would take the whole host process down (the reproduction
//! kills the test binary with SIGSEGV).
//!
//! cargo test --release --test abi_spec -- --test-threads=1
use std::ffi::CString;
use std::ptr;

use yampdf::capi_service::{yampdf_free, yampdf_render_json, YAMPDF_ERR};

#[test]
fn a_null_out_pointer_is_refused_without_a_crash() {
    let job = CString::new("{}").unwrap();
    let mut pdf: *mut u8 = ptr::null_mut();
    let mut len: usize = 0;
    let mut json: *mut std::ffi::c_char = ptr::null_mut();
    assert_eq!(
        unsafe {
            yampdf_render_json(job.as_ptr(), ptr::null(), ptr::null_mut(), &mut len, &mut json)
        },
        YAMPDF_ERR
    );
    assert_eq!(
        unsafe {
            yampdf_render_json(job.as_ptr(), ptr::null(), &mut pdf, ptr::null_mut(), &mut json)
        },
        YAMPDF_ERR
    );
    assert_eq!(
        unsafe {
            yampdf_render_json(job.as_ptr(), ptr::null(), &mut pdf, &mut len, ptr::null_mut())
        },
        YAMPDF_ERR
    );
}

#[test]
fn a_null_job_pointer_is_refused_with_a_diagnostic() {
    let mut pdf: *mut u8 = ptr::null_mut();
    let mut len: usize = 0;
    let mut json: *mut std::ffi::c_char = ptr::null_mut();
    assert_eq!(
        unsafe { yampdf_render_json(ptr::null(), ptr::null(), &mut pdf, &mut len, &mut json) },
        YAMPDF_ERR
    );
    assert!(pdf.is_null());
    assert_eq!(len, 0);
    assert!(!json.is_null(), "the diagnostic must be returned");
    unsafe { yampdf_free(json as *mut u8, 0) };
}

#[test]
fn the_diagnostic_string_never_fails_to_convert() {
    // An interior NUL would make the C conversion fail; it is replaced
    // instead, because a panic must never cross the FFI boundary.
    assert_eq!(yampdf::capi_service::c_string_lossy("plain").to_bytes(), b"plain");
    assert_eq!(yampdf::capi_service::c_string_lossy("a\0b").to_bytes(), b"a b");
}
