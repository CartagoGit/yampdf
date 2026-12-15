---
id: x-b88d8a9a
title: "buffer bulk PDF staging writes"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:43:29.417Z
shipped-in:
  - "ec3317f3014f"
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
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --lib pdf::pdf_service::bulk_merge_service` passes and `cargo build --release --locked --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker` succeeds."
- shipped-in: `ec3317f3014f`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ec3317f3014f, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 1/1: (1) Ran the exact filtered Cargo test in G127:7 passed,0 failed,98 filtered out,exit0 in1.27s. Ran the exact release worker build:exit0,finished release target in2… — Gate none. Combined acceptance criterion fully verified in G127.

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --lib pdf::pdf_service::bulk_merge_service` passes and `cargo build --release --locked --manifest-path product/yampdf/core/Cargo.toml --bin yampdf-worker` succeeds.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1773531,"agent":"gpt-5.6-luna","at":"2026-12-14T22:43:40.245Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-b88d8a9a-all-G2/buffer-bulk-merge","wallMs":15289531}
