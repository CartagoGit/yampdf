//! YamPdf worker binary — the universal transport the TS/Python/PHP
//! adapters spawn (framed protocol v0). No bun/node runtime needed at the
//! consumer side.
fn main() {
    yampdf::worker_service::run();
}