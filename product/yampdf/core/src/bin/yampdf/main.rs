//! Standalone command-line entry point for the Cargo package.
fn main() -> std::process::ExitCode {
    std::process::ExitCode::from(yampdf::transport::cli_service::run_cli())
}
