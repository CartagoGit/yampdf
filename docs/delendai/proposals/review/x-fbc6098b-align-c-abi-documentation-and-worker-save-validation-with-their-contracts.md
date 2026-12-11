---
id: x-fbc6098b
title: "Align C ABI documentation and worker save validation with their contracts"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:42:30.946Z
---

# x-fbc6098b — Align C ABI documentation and worker save validation with their contracts

## goal

Consumers can identify which operations return PDF bytes through the C ABI, and worker save rejects a present non-boolean overwrite flag.

## why

On the audited release, the Rust ABI comment promises worker operations and save silently interprets a malformed overwrite flag as false. These are independently verified contract discrepancies.

## non-goals

- Preserve the C ABI signatures and the atomic local save implementation. Keep the existing default of no overwrite.

## slices

- global_gate: none

### S1 — Document the render-only C ABI and share strict overwrite parsing
- **Status**: pending
- **Files**: `product/yampdf/core/include/yampdf.h`, `product/yampdf/core/src/abi/capi_service.rs`, `product/yampdf/core/src/transport/mod.rs`, `product/yampdf/core/src/transport/bulk_merge_request.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Document the actual planner operations in the C header and Rust API. Expose existing worker transport operations separately. Parse the optional overwrite boolean once for both file merge and save, returning a diagnostic for malformed input before file output.
- acceptance:
  - "`cargo test --locked --offline --test worker_contract_spec` verifies save rejects invalid overwrite values, leaves the original bytes intact and preserves omitted/false and true behavior; existing file merge assertions remain green."
  - "`bun run validate` and the C ABI checks in the normal Rust tests succeed."
- ledger: {"activeMs":451353,"agent":"gpt-6.2-sol","at":"2026-12-11T07:54:29.353Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-fbc6098b-S1/align-worker-save-validation-and-c-surface","wallMs":451353}
- shipped-in: `803a167b473a`

## acceptance

- `cargo test --locked --offline --test worker_contract_spec` verifies save rejects invalid overwrite values, leaves the original bytes intact and preserves omitted/false and true behavior; existing file merge assertions remain green.
- `bun run validate` and the C ABI checks in the normal Rust tests succeed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:42:34.369Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-fbc6098b-all/align-worker-save-and-c-abi-contracts"}
