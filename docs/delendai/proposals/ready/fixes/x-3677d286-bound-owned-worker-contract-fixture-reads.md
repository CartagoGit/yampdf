---
id: x-3677d286
title: "bound owned worker contract fixture reads"
kind: fix
status: ready
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:03:15.263Z
---

# x-3677d286 — bound owned worker contract fixture reads

## goal

Make the native worker contract fixture fail promptly with an operation and phase diagnostic when an owned worker stalls, while preserving valid frame assertions and portable cleanup.

## why

The offline worker fixture synchronously reads worker stdout with no deadline and discards stderr. A stalled or partial worker can therefore consume the entire job budget without actionable evidence. An unusually long Windows run motivated this change; its cause has not yet been established.

## non-goals

- No production worker changes
- No workflow timeout increase
- No shell-specific process control

## slices

- global_gate: none

### S1 — bounded portable worker fixture
- **Status**: pending
- **Files**: `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: none
- **Decisions**: Give the whole fixture a 30-second budget including child shutdown. The test owns the child process while a scoped driver owns its pipes. Record the current operation and drain stderr while retaining only the first 4 KiB. Stop and reap the same child on expiry.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec -- --test-threads=1` keeps valid worker frames green and fails a synthetic silent child within a bounded deadline with owned kill/reap and an operation/phase diagnostic."

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec -- --test-threads=1` keeps valid worker frames green and fails a synthetic silent child within a bounded deadline with owned kill/reap and an operation/phase diagnostic.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T22:03:20.870Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-3677d286-all/bounded-worker-contract-fixture"}
