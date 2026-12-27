---
id: x-3f491aa7
title: "Recover the tested native Rust PDF command line"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:45:40.133Z
---

# x-3f491aa7 — Recover the tested native Rust PDF command line

## goal

Restore the native command path for rendering, repeating, merging and inspecting PDFs without a JavaScript runtime.

## why

The tested implementation was left in the release-0.42.1 checkpoint and the existing npm command is provisioning-only.

## non-goals

- Do not claim registry-installed CLI parity or verified Windows cancellation. Preserve the worker transport and existing npm setup command. Package-native entry points need their own acceptance and releases.

## slices

- global_gate: none

### S1 — Rehydrate and exercise the exact native worker CLI patch
- **Status**: review
- **Files**: `product/yampdf/core/src/bin/yampdf_worker/main.rs`, `product/yampdf/core/src/io/source_reader_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/transport/bulk_merge_request.rs`, `new:product/yampdf/core/src/transport/cli_service.rs`, `product/yampdf/core/src/transport/mod.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/cli_spec.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `cargo test --locked --offline --test cli_spec --test worker_contract_spec --test engine_startup_spec -- --test-threads=1` from the core with the approved pinned engine."
  - "Run the two focused CLI/source-budget unit tests and `bun run validate`; exercise native render, file-backed repeat, merge and inspect with an independent qpdf check and no Node or Bun on the command PATH."
- shipped-in: `030d3a43077b`
- review-state: in_review
- review-implementer: gpt-6-luna
- ledger: {"activeMs":153683,"agent":"gpt-6-luna","at":"2026-12-27T13:56:43.683Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-3f491aa7-S1/recover-the-tested-native-rust-pdf-command-line","wallMs":153683}

## acceptance

- Run `cargo test --locked --offline --test cli_spec --test worker_contract_spec --test engine_startup_spec -- --test-threads=1` from the core with the approved pinned engine.
- Run the two focused CLI/source-budget unit tests and `bun run validate`; exercise native render, file-backed repeat, merge and inspect with an independent qpdf check and no Node or Bun on the command PATH.
