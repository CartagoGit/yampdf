---
id: x-b88d8a9a
title: "buffer bulk PDF staging writes"
kind: fix
status: review
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:43:29.417Z
---

# x-b88d8a9a — buffer bulk PDF staging writes

## goal

Reuse a bounded 64 KiB staging buffer for bulk merge output while preserving finish, sync, cancellation and atomic publication.

## why

Bulk merge writes tiny PDF objects directly to a staging file, causing excessive write-family syscalls on large synthetic merges; repeat already uses the shared buffer.

## non-goals

- No production contract changes
- No output format or offset changes
- No publish or integration

## slices

- global_gate: none

### S1 — buffer bulk staging writer
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --lib pdf::pdf_service::bulk_merge_service` passes and `cargo build --release --locked --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker` succeeds."
- shipped-in: `ec3317f3014f`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --lib pdf::pdf_service::bulk_merge_service` passes and `cargo build --release --locked --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker` succeeds.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1773531,"agent":"gpt-5.6-luna","at":"2026-12-14T22:43:40.245Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-b88d8a9a-all-G2/buffer-bulk-merge","wallMs":15289531}
