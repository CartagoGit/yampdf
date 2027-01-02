use std::{env, fs, path::PathBuf};

fn main() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("Cargo sets the manifest directory"));
    let schema_path = manifest_dir.join("../core/contract/job.schema.json");
    println!("cargo:rerun-if-changed={}", schema_path.display());

    let schema: serde_json::Value = serde_json::from_slice(
        &fs::read(&schema_path).expect("read the shared neutral job schema"),
    )
    .expect("parse the shared neutral job schema");
    let repeat_limit = schema["definitions"]["defaultRepeatCount"]["maximum"]
        .as_u64()
        .expect("the shared schema defines a repeat count limit");
    let inline_pdf = &schema["x-yampdf-inline-pdf-limits"];
    let input_pdf_bytes = inline_pdf["decodedPdfBytes"]
        .as_u64()
        .expect("the shared schema defines an inline PDF byte limit");
    let aggregate_pdf_bytes = inline_pdf["aggregateDecodedBytes"]
        .as_u64()
        .expect("the shared schema defines an aggregate inline PDF byte limit");
    let repeat_page_limit = inline_pdf["pages"]
        .as_u64()
        .expect("the shared schema defines an inline PDF page limit");
    let merge_input_limit = schema["properties"]["inputsBase64"]["maxItems"]
        .as_u64()
        .expect("the shared schema defines an inline merge input limit");
    let source_box_runs = schema["x-yampdf-file-repeat-limits"]["sourceBoxRuns"]
        .as_u64()
        .expect("the shared schema defines a source box run limit");

    let generated = format!(
        "pub(crate) const REPEAT_PAGE_LIMIT: usize = {repeat_limit};\n\
         pub(crate) const MAX_INLINE_PDF_BYTES: usize = {input_pdf_bytes};\n\
         pub(crate) const MAX_AGGREGATE_PDF_BYTES: usize = {aggregate_pdf_bytes};\n\
         pub(crate) const MAX_INLINE_MERGE_INPUTS: usize = {merge_input_limit};\n\
         pub(crate) const MAX_INLINE_PDF_PAGES: usize = {repeat_page_limit};\n\
         pub(crate) const MAX_WASM_OUTPUT_BYTES: usize = {aggregate_pdf_bytes};\n\
         pub(crate) const SOURCE_BOX_RUN_LIMIT: usize = {source_box_runs};\n",
    );
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("Cargo sets the build output directory"));
    fs::write(out_dir.join("repeat_limit.rs"), generated).expect("write shared repeat limits");
}
