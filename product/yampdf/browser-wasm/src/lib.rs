//! Browser-target C ABI for one pure in-memory operation from the shared core.
//!
//! This crate deliberately imports the shared Rust source modules by path. It
//! does not compile the native browser engine, network transport, or worker
//! API, and it does not provide HTML/CSS rendering in the browser.

pub mod contract;
pub mod io;
pub mod pdf;

const MAX_PDF_BYTES: usize = 64 * 1024 * 1024;

/// Allocate an input buffer in the module's linear memory.
#[no_mangle]
pub extern "C" fn yampdf_wasm_alloc(length: usize) -> *mut u8 {
    if length == 0 || length > MAX_PDF_BYTES {
        return std::ptr::null_mut();
    }

    let mut buffer = Vec::new();
    if buffer.try_reserve_exact(length).is_err() {
        return std::ptr::null_mut();
    }
    buffer.resize(length, 0);
    Box::leak(buffer.into_boxed_slice()).as_mut_ptr()
}

/// Release a buffer returned by [`yampdf_wasm_alloc`].
///
/// # Safety
/// `pointer` and `length` must be the exact pair returned for a live buffer by
/// this module's allocator. The allocation may be released only once.
#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_dealloc(pointer: *mut u8, length: usize) {
    if !pointer.is_null() {
        let allocation = std::ptr::slice_from_raw_parts_mut(pointer, length);
        unsafe { drop(Box::from_raw(allocation)); }
    }
}

/// Inspect a PDF and return its page count.
///
/// Returns `-1` for an invalid buffer, `-2` for an invalid PDF, or `-3` when
/// the page count does not fit the ABI's signed 32-bit result.
///
/// # Safety
/// `pointer` must address `length` readable bytes in this module's linear
/// memory for the duration of the call.
#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_inspect_pages(pointer: *const u8, length: usize) -> i32 {
    if pointer.is_null() || length == 0 || length > MAX_PDF_BYTES {
        return -1;
    }

    let bytes = unsafe { std::slice::from_raw_parts(pointer, length) };
    match pdf::pdf_service::inspect(bytes, "inspect") {
        Ok(result) => i32::try_from(result.pages).unwrap_or(-3),
        Err(_) => -2,
    }
}
