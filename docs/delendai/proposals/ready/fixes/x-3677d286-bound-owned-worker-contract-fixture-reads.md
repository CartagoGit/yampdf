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

The Windows fixture synchronously read_exact()s worker stdout with no deadline and discards stderr, so a stalled or partial worker consumes the entire job timeout without actionable evidence.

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
- **Decisions**: none
- acceptance:
  - "`cargo test --release --test worker_contract_spec -- --test-threads=1` keeps valid worker frames green and fails a synthetic silent child within a bounded deadline with owned kill/reap and an operation/phase diagnostic."

## acceptance

- `cargo test --release --test worker_contract_spec -- --test-threads=1` keeps valid worker frames green and fails a synthetic silent child within a bounded deadline with owned kill/reap and an operation/phase diagnostic.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T22:03:20.870Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-3677d286-all/bounded-worker-contract-fixture"}
