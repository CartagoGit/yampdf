//! Browser-target C ABI for bounded pure PDF operations from the shared core.
//!
//! This crate deliberately imports shared Rust source modules by path. It does
//! not compile the native browser engine, network transport, or Preview worker
//! API, and it does not provide HTML/CSS rendering in the browser.

pub mod contract;
pub mod io;
pub mod pdf;

use contract::errors_constant::{YamPdfError, INVALID_INPUT, OVERFLOW};
use contract::job_contract::{
    MAX_AGGREGATE_PDF_BYTES, MAX_INLINE_MERGE_INPUTS, MAX_INLINE_PDF_BYTES,
    MAX_INLINE_PDF_PAGES, MAX_WASM_OUTPUT_BYTES, REPEAT_PAGE_LIMIT,
};

/// A result whose fields remain owned by this module until `result_release`.
/// JavaScript reads it only through the exported accessors below.
pub struct WasmPdfResult {
    ok: bool,
    bytes: Vec<u8>,
    code: String,
    message: String,
}

fn result_ok(bytes: Vec<u8>) -> *mut WasmPdfResult {
    if output_exceeds_limit(bytes.len()) {
        return result_error(YamPdfError::new(
            OVERFLOW,
            "browserPdf",
            format!("PDF output exceeds the {MAX_WASM_OUTPUT_BYTES}-byte browser limit"),
        ));
    }
    Box::into_raw(Box::new(WasmPdfResult { ok: true, bytes, code: String::new(), message: String::new() }))
}

fn result_error(error: YamPdfError) -> *mut WasmPdfResult {
    Box::into_raw(Box::new(WasmPdfResult {
        ok: false,
        bytes: Vec::new(),
        code: error.code.to_owned(),
        message: error.message,
    }))
}

fn invalid(operation: &str, message: impl Into<String>) -> *mut WasmPdfResult {
    result_error(YamPdfError::new(INVALID_INPUT, operation, message))
}

/// Allocate an input buffer in the module's linear memory.
///
/// The per-buffer limit is read from the shared neutral job schema.
#[no_mangle]
pub extern "C" fn yampdf_wasm_alloc(length: usize) -> *mut u8 {
    if length == 0 || length > MAX_INLINE_PDF_BYTES {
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
    if pointer.is_null() || length == 0 || length > MAX_INLINE_PDF_BYTES {
        return -1;
    }

    let bytes = unsafe { std::slice::from_raw_parts(pointer, length) };
    match pdf::pdf_service::inspect(bytes, "inspect") {
        Ok(result) => i32::try_from(result.pages).unwrap_or(-3),
        Err(_) => -2,
    }
}

/// Merge ordered PDF buffers using the shared inline merge limits.
///
/// # Safety
/// Both tables must address `count` readable `usize` values in this module's
/// linear memory. Each pointer in `input_pointers` must address the number of
/// readable bytes specified by the matching entry in `input_lengths`.
#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_merge(
    input_pointers: *const usize,
    input_lengths: *const usize,
    count: usize,
) -> *mut WasmPdfResult {
    let inputs = match unsafe { read_inputs(input_pointers, input_lengths, count, "merge") } {
        Ok(inputs) => inputs,
        Err(error) => return result_error(error),
    };
    // The shared merge helper applies page, object, aggregate-byte, and graph
    // limits. It takes owned vectors, so this copy is bounded by the schema's
    // 128 MiB aggregate decoded-PDF limit.
    let owned: Vec<Vec<u8>> = inputs.into_iter().map(<[u8]>::to_vec).collect();
    match pdf::pdf_service::merge_inline_bytes(&owned, false, false, "merge") {
        Ok(result) => result_ok(result.pdf),
        Err(error) => result_error(error),
    }
}

/// Repeat one PDF using the shared repeat and page limits.
///
/// # Safety
/// `pointer` must address `length` readable bytes in this module's linear
/// memory for the duration of the call.
#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_repeat(
    pointer: *const u8,
    length: usize,
    copies: usize,
) -> *mut WasmPdfResult {
    if pointer.is_null() || length == 0 || length > MAX_INLINE_PDF_BYTES {
        return invalid("repeat", format!("input PDF must contain between 1 and {MAX_INLINE_PDF_BYTES} bytes"));
    }
    if copies == 0 || copies > REPEAT_PAGE_LIMIT {
        return invalid("repeat", format!("copies must be between 1 and {REPEAT_PAGE_LIMIT}"));
    }
    let bytes = unsafe { std::slice::from_raw_parts(pointer, length) };
    match pdf::pdf_service::repeat(bytes, copies, "repeat") {
        Ok(output) => result_ok(output),
        Err(error) => result_error(error),
    }
}

unsafe fn read_inputs<'a>(
    input_pointers: *const usize,
    input_lengths: *const usize,
    count: usize,
    operation: &str,
) -> Result<Vec<&'a [u8]>, YamPdfError> {
    if count == 0 || count > MAX_INLINE_MERGE_INPUTS {
        return Err(YamPdfError::new(
            INVALID_INPUT,
            operation,
            format!("merge requires between 1 and {MAX_INLINE_MERGE_INPUTS} PDF inputs"),
        ));
    }
    if input_pointers.is_null() || input_lengths.is_null() {
        return Err(YamPdfError::new(INVALID_INPUT, operation, "merge input tables are missing"));
    }
    let pointers = unsafe { std::slice::from_raw_parts(input_pointers, count) };
    let lengths = unsafe { std::slice::from_raw_parts(input_lengths, count) };
    let mut total = 0usize;
    let mut inputs = Vec::with_capacity(count);
    for (index, (&address, &length)) in pointers.iter().zip(lengths).enumerate() {
        if address == 0 || length == 0 || length > MAX_INLINE_PDF_BYTES {
            return Err(YamPdfError::new(
                INVALID_INPUT,
                operation,
                format!("input {index} must contain between 1 and {MAX_INLINE_PDF_BYTES} bytes"),
            ));
        }
        total = total.checked_add(length).ok_or_else(|| {
            YamPdfError::new(INVALID_INPUT, operation, "aggregate PDF input length overflow")
        })?;
        if total > MAX_AGGREGATE_PDF_BYTES {
            return Err(YamPdfError::new(
                INVALID_INPUT,
                operation,
                format!("aggregate PDF inputs exceed {MAX_AGGREGATE_PDF_BYTES} bytes"),
            ));
        }
        inputs.push(unsafe { std::slice::from_raw_parts(address as *const u8, length) });
    }
    Ok(inputs)
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_is_ok(result: *const WasmPdfResult) -> i32 {
    unsafe { result.as_ref() }.map_or(0, |result| if result.ok { 1 } else { 0 })
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_bytes_pointer(result: *const WasmPdfResult) -> *const u8 {
    unsafe { result.as_ref() }.map_or(std::ptr::null(), |result| result.bytes.as_ptr())
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_bytes_length(result: *const WasmPdfResult) -> usize {
    unsafe { result.as_ref() }.map_or(0, |result| result.bytes.len())
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_code_pointer(result: *const WasmPdfResult) -> *const u8 {
    unsafe { result.as_ref() }.map_or(std::ptr::null(), |result| result.code.as_ptr())
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_code_length(result: *const WasmPdfResult) -> usize {
    unsafe { result.as_ref() }.map_or(0, |result| result.code.len())
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_message_pointer(result: *const WasmPdfResult) -> *const u8 {
    unsafe { result.as_ref() }.map_or(std::ptr::null(), |result| result.message.as_ptr())
}

#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_message_length(result: *const WasmPdfResult) -> usize {
    unsafe { result.as_ref() }.map_or(0, |result| result.message.len())
}

/// Release the result and all data buffers owned by it.
///
/// # Safety
/// `result` must be a live pointer returned by this module exactly once.
#[no_mangle]
pub unsafe extern "C" fn yampdf_wasm_result_release(result: *mut WasmPdfResult) {
    if !result.is_null() {
        unsafe { drop(Box::from_raw(result)); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{dictionary, Dictionary, Document, Object};

    fn one_page_pdf(width: i64) -> Vec<u8> {
        let mut document = Document::with_version("1.5");
        let pages_id = document.new_object_id();
        let page_id = document.new_object_id();
        let mut pages = Dictionary::new();
        pages.set("Type", "Pages");
        pages.set("Kids", vec![Object::Reference(page_id)]);
        pages.set("Count", 1);
        document.objects.insert(pages_id, Object::Dictionary(pages));
        document.objects.insert(page_id, Object::Dictionary(dictionary! {
            "Type" => "Page",
            "Parent" => Object::Reference(pages_id),
            "MediaBox" => vec![0.into(), 0.into(), width.into(), 792.into()],
        }));
        let catalog_id = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => Object::Reference(pages_id) });
        document.trailer.set("Root", Object::Reference(catalog_id));
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    unsafe fn result_text(pointer: *const u8, length: usize) -> String {
        if pointer.is_null() || length == 0 { return String::new(); }
        String::from_utf8_lossy(unsafe { std::slice::from_raw_parts(pointer, length) }).into_owned()
    }

    #[test]
    fn exports_merge_in_order_and_repeat_with_shared_geometry() {
        let first = one_page_pdf(200);
        let second = one_page_pdf(400);
        let pointers = [first.as_ptr() as usize, second.as_ptr() as usize];
        let lengths = [first.len(), second.len()];
        let merged = unsafe { yampdf_wasm_merge(pointers.as_ptr(), lengths.as_ptr(), 2) };
        assert_eq!(unsafe { yampdf_wasm_result_is_ok(merged) }, 1);
        let pointer = unsafe { yampdf_wasm_result_bytes_pointer(merged) };
        let length = unsafe { yampdf_wasm_result_bytes_length(merged) };
        let merged_bytes = unsafe { std::slice::from_raw_parts(pointer, length) }.to_vec();
        let inspection = pdf::pdf_service::inspect(&merged_bytes, "inspect").unwrap();
        assert_eq!(inspection.pages, 2);
        assert!(inspection.boxes_mm[0].0 < inspection.boxes_mm[1].0);
        unsafe { yampdf_wasm_result_release(merged); }

        let repeated = unsafe { yampdf_wasm_repeat(first.as_ptr(), first.len(), 3) };
        assert_eq!(unsafe { yampdf_wasm_result_is_ok(repeated) }, 1);
        let pointer = unsafe { yampdf_wasm_result_bytes_pointer(repeated) };
        let length = unsafe { yampdf_wasm_result_bytes_length(repeated) };
        let repeated_bytes = unsafe { std::slice::from_raw_parts(pointer, length) };
        assert_eq!(pdf::pdf_service::inspect(repeated_bytes, "inspect").unwrap().pages, 3);
        unsafe { yampdf_wasm_result_release(repeated); }
    }

    #[test]
    fn rejects_bad_counts_and_malformed_pdfs_with_stable_codes() {
        let too_many = unsafe { yampdf_wasm_merge(std::ptr::null(), std::ptr::null(), MAX_INLINE_MERGE_INPUTS + 1) };
        assert_eq!(unsafe { result_text(yampdf_wasm_result_code_pointer(too_many), yampdf_wasm_result_code_length(too_many)) }, INVALID_INPUT);
        unsafe { yampdf_wasm_result_release(too_many); }

        let malformed = [0u8; 8];
        let repeated = unsafe { yampdf_wasm_repeat(malformed.as_ptr(), malformed.len(), 1) };
        assert_eq!(unsafe { result_text(yampdf_wasm_result_code_pointer(repeated), yampdf_wasm_result_code_length(repeated)) }, "PDF_INVALID");
        unsafe { yampdf_wasm_result_release(repeated); }
    }

    #[test]
    fn rejects_repeat_limit_and_checks_output_limit_without_large_allocation() {
        let input = one_page_pdf(200);
        let invalid = unsafe { yampdf_wasm_repeat(input.as_ptr(), input.len(), REPEAT_PAGE_LIMIT + 1) };
        assert_eq!(unsafe { result_text(yampdf_wasm_result_code_pointer(invalid), yampdf_wasm_result_code_length(invalid)) }, INVALID_INPUT);
        unsafe { yampdf_wasm_result_release(invalid); }
        assert!(MAX_WASM_OUTPUT_BYTES < usize::MAX);
        assert_eq!(MAX_INLINE_PDF_PAGES, REPEAT_PAGE_LIMIT);
        assert!(output_exceeds_limit(MAX_WASM_OUTPUT_BYTES + 1));
        assert!(!output_exceeds_limit(MAX_WASM_OUTPUT_BYTES));
    }

    #[test]
    fn allocator_releases_a_schema_bounded_input_buffer() {
        let pointer = yampdf_wasm_alloc(MAX_INLINE_PDF_BYTES);
        assert!(!pointer.is_null());
        unsafe { yampdf_wasm_dealloc(pointer, MAX_INLINE_PDF_BYTES); }
        assert!(yampdf_wasm_alloc(MAX_INLINE_PDF_BYTES + 1).is_null());
    }
}

fn output_exceeds_limit(length: usize) -> bool {
    length > MAX_WASM_OUTPUT_BYTES
}
