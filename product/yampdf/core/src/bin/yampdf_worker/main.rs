//! YamPdf worker binary — the universal transport the TS/Python/PHP
//! adapters spawn (framed protocol v0). No bun/node runtime needed at the
//! consumer side.
#[cfg(all(feature = "pdf-signatures", target_os = "linux"))]
fn main() {
    #[cfg(target_os = "linux")]
    if let Some(status) = yampdf::io::worker_supervisor_service::run_if_requested() {
        std::process::exit(status);
    }
    if let Some(status) = yampdf::transport::cli_service::run_if_requested() {
        std::process::exit(status);
    }
    let registry = match yampdf::transport::signer_config_service::load_from_env() {
        Ok(registry) => registry,
        Err(_) => {
            // Deliberately omit paths, configuration contents and OpenSSL
            // diagnostics. The worker stays alive with signing disabled.
            eprintln!("YamPdf signer startup configuration rejected; signing disabled");
            yampdf::transport::signer_registry_service::SignerRegistry::empty()
        }
    };
    yampdf::worker_service::run_with_signers(registry);
}

#[cfg(not(all(feature = "pdf-signatures", target_os = "linux")))]
fn main() {
    #[cfg(target_os = "linux")]
    if let Some(status) = yampdf::io::worker_supervisor_service::run_if_requested() {
        std::process::exit(status);
    }
    if let Some(status) = yampdf::transport::cli_service::run_if_requested() {
        std::process::exit(status);
    }
    yampdf::worker_service::run();
}
