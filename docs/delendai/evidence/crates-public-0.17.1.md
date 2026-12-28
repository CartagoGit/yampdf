# YamPdf Rust 0.17.1 public consumer evidence

The [crates.io package](https://crates.io/crates/yampdf/0.17.1) matched the certified candidate for core 0.17.1 from the [release promotion](https://github.com/CartagoGit/yampdf/pull/89). The public index checksum and downloaded archive both matched SHA-256 `a4ea5eeca1961a891fbbc9a630a63cfbbe83e30fcb2f0358c37ae2406e0c887d`.

The [protected publication and public consumer workflow](https://github.com/CartagoGit/yampdf/actions/runs/52190782222) verified OIDC publication and a fresh Cargo consumer on Linux x64 glibc. It rendered and inspected A5 output, saved the result, merged a two-page PDF, and repeated rendering with networking disabled. qpdf and pdftotext checked the real output. A standalone CLI installed from the same public crate and rendered A5 output with networking disabled, without invoking Node or Bun. The release ledger binds the proof to workflow attempt 1 and preserves earlier registry receipts.
