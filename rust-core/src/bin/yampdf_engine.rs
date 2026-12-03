//! YamPdf engine manager CLI (r-6d636c78) — thin native entry the Bun tools
//! spawn: `yampdf-engine status|ensure|pin [policy]`. All logic lives in the
//! library module; this bin only forwards argv and the exit code.
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(yampdf::engine_manager_service::cli(&args));
}