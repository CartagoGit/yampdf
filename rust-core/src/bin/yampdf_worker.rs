//! YamPdf native worker binary (roadmap S11) — the universal transport the
//! TS/Python/PHP adapters spawn. Same framed protocol v0 as the TS worker;
//! no bun/node runtime needed at the consumer side.
fn main() {
    yampdf::worker_service::run();
}