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
fn missing_output_slots_leave_all_supplied_slots_untouched() {
    let job = CString::new("{}").unwrap();
    let mut pdf_marker = 0u8;
    let mut json_marker = 0 as std::ffi::c_char;
    let original_pdf = &mut pdf_marker as *mut _;
    let original_json = &mut json_marker as *mut _;

    // Exercise every incomplete subset, including three missing slots.
    for missing in 1..=7 {
        let (mut pdf, mut len, mut json) = (original_pdf, usize::MAX, original_json);
        let status = unsafe {
            yampdf_render_json(
                job.as_ptr(),
                ptr::null(),
                if missing & 1 == 0 { &mut pdf } else { ptr::null_mut() },
                if missing & 2 == 0 { &mut len } else { ptr::null_mut() },
                if missing & 4 == 0 { &mut json } else { ptr::null_mut() },
            )
        };
        assert_eq!(status, YAMPDF_ERR);
        assert_eq!((pdf, len, json), (original_pdf, usize::MAX, original_json), "mask {missing}");
    }
}

#[test]
fn a_null_job_pointer_is_refused_with_a_diagnostic() {
    let mut marker = 0u8;
    let mut pdf: *mut u8 = &mut marker;
    let mut len = usize::MAX;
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
