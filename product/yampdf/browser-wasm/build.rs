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
    let source_box_runs = schema["x-yampdf-file-repeat-limits"]["sourceBoxRuns"]
        .as_u64()
        .expect("the shared schema defines a source box run limit");

    let generated = format!(
        "pub(crate) const REPEAT_PAGE_LIMIT: usize = {repeat_limit};\npub(crate) const SOURCE_BOX_RUN_LIMIT: usize = {source_box_runs};\n",
    );
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("Cargo sets the build output directory"));
    fs::write(out_dir.join("repeat_limit.rs"), generated).expect("write shared repeat limits");
}
