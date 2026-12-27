---
id: f-ab1fd50a
title: "Qualify a Rust-native CLI from the ordinary Cargo package"
kind: feat
status: review
type: proposal
track: product
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:03:37.038Z
---

# f-ab1fd50a — Qualify a Rust-native CLI from the ordinary Cargo package

## goal

Install and use a Rust-native yampdf executable from the same crates.io package, with rendered PDF output and useful diagnostics in a clean consumer without a JavaScript runtime.

## why

The release matrix qualifies the Rust library but the Cargo manifest exposes only yampdf-worker and yampdf-engine. The existing user-facing runner executes trusted scripts with Bun. Qualified Rust library installation therefore does not prove that the ordinary Rust consumer has an idiomatic CLI.

## non-goals

- No registry writes during implementation or qualification.
- No second crate or repository, duplicate renderer, daemon, or JavaScript runtime dependency.
- No claim that Preview runs inside Rust or that Rust commands execute Bun scripts.

## slices

- global_gate: none

### S1 — Expose native render and inspect commands
- **Status**: review
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/src/transport/cli_service.rs`, `new:product/yampdf/core/src/bin/yampdf/main.rs`, `new:product/yampdf/core/tests/native_cli_spec.rs`, `product/yampdf/core/README.md`
- **Gate**: none
- **Decisions**: Expose the Cargo binary as a thin adapter around the existing native CLI service. Retain the worker CLI flag and framed defaults. Add a direct HTML input to the shared render route that builds a neutral htmlFile job. Verify the alias exposes shared help, version, diagnostics, render and inspect without JavaScript.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test native_cli_spec` for help, version, invalid input, inspection and genuine render output."
  - "Run `cargo install --locked --path product/yampdf/core --bin yampdf` with an isolated install root, invoke the executable from outside the checkout, and validate the generated PDF using qpdf and Poppler with no JavaScript runtime used."
  - "Run `bun run validate` and preserve the existing Rust SDK and worker entry points."
- shipped-in: `e9665144322c`
- ledger: {"activeMs":294269,"agent":"gpt-6.2-sol","at":"2026-12-27T19:10:27.269Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ab1fd50a-S1/rust-native-cli","wallMs":294269}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test native_cli_spec` for help, version, invalid input, inspection and genuine render output.
- Run `cargo install --locked --path product/yampdf/core --bin yampdf` with an isolated install root, invoke the executable from outside the checkout, and validate the generated PDF using qpdf and Poppler with no JavaScript runtime used.
- Run `bun run validate` and preserve the existing Rust SDK and worker entry points.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:03:43.165Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-ab1fd50a-all/work"}
