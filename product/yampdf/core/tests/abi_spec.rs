//! The C ABI through its PUBLIC surface.
//!
//! A null out pointer is refused BEFORE anything is written, so the error
//! path never dereferences the pointer it rejects. The conversion of the
//! diagnostic string is proven with the code that does it, in the module's
//! own tests: making that helper public would have added a new public Rust
//! API for the sake of a test, which the crate does not do.
//!
//! cargo test --release --test abi_spec -- --test-threads=1
use std::ffi::CString;
use std::ptr;

use yampdf::capi_service::{yampdf_free, yampdf_render_json, yampdf_version, YAMPDF_ERR};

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
fn the_library_version_is_readable_and_stable() {
    let v = unsafe { std::ffi::CStr::from_ptr(yampdf_version()) };
    let text = v.to_str().unwrap();
    assert_eq!(text, env!("CARGO_PKG_VERSION"));
}
