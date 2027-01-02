# Rust 0.15.0 public publication evidence

The independently released `yampdf` crate is available at [crates.io/crates/yampdf/0.15.0](https://crates.io/crates/yampdf/0.15.0). Its [core component release](https://github.com/CartagoGit/yampdf/releases/tag/core%2Fv0.15.0) is carried by the [YamPdf 0.40.0 project release](https://github.com/CartagoGit/yampdf/releases/tag/v0.40.0).

The original component promotion is [PR 75](https://github.com/CartagoGit/yampdf/pull/75), at `b72554881b4195fcd31a447a7d772cb56bccf6d9`. The protected publishing workflow source is [PR 78](https://github.com/CartagoGit/yampdf/pull/78), at `11ef774806aeb8d6237411a28cd6af9ef5404c22`. [Workflow run 50689327172](https://github.com/CartagoGit/yampdf/actions/runs/50689327172), attempt 2, completed candidate admission, publication and independent ordinary public consumer proof successfully.

The exact archive is 423,955 bytes with SHA-256 `8d111741ef7a91da00c4b3e926d4dfbe52a4e75f17426ab8cf5fe61bcbc8f457`. The anonymous crates.io sparse index checksum and archive bytes agree with the certified candidate.

The public consumer resolved the exact crate through Cargo in a clean Linux container, verified its registry checksum in `Cargo.lock`, rendered an A5 PDF and checked geometry and text with qpdf and pdftotext. It inspected the one-page render, merged two pages and saved the resulting PDF. The separate warm container ran with networking disabled, reusing verified engine activation; it rendered, inspected, merged and saved again. The fixture and its temporary cache were removed afterward. Exact artifact identities and proof digests live in `releases/state.json` under `publicationReceipts.core` and `publicationHistory.core`, and can be re-admitted by `record-crates.script.ts`.

The owner confirmed configuration of the subsequent crates.io trusted publisher. The OIDC step handoff correction is tracked separately in proposal `x-c971d1c3`. The initial bootstrap proof does not establish a successful OIDC token exchange.
