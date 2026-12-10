---
id: x-21e09e81
title: "Synchronize the detached engine verifier test fixture"
kind: fix
status: review
type: proposal
track: ci
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:04:22.869Z
---

# x-21e09e81 — Synchronize the detached engine verifier test fixture

## goal

Prove descendant reclamation after the verifier exits with a scheduler-independent test fixture.

## why

On the security integration run 48667169287, the verifier parent completed before its asynchronous child wrote the fixture's owner marker. Cleanup may legitimately reclaim the process at that point, so the test incorrectly failed while checking the missing marker.

## non-goals

- No changes to production cleanup, deadlines, ownership checks or CI gating.

## slices

- global_gate: none

### S1 — Wait for both child probe files before the test verifier exits
- **Status**: pending
- **Files**: `core/tests/engine_trust_spec.rs`
- **Gate**: type
- **Decisions**: The detached child records PID and ownership then publishes a readiness directory before remaining alive as a pipe holder. The parent waits under the existing bounded production verification deadline, prints the approved version, and exits. Existing ownership, cache integrity and proc disappearance assertions remain.
- acceptance:
  - "`cargo test --manifest-path core/Cargo.toml --locked --release --test engine_trust_spec -- --test-threads=1` passes all seven scenarios including the ownership and cleanup assertions."
  - "`cargo test --manifest-path core/Cargo.toml --locked --release --test engine_trust_spec -- a_reparented_verifier_descendant_is_claimed_after_root_exit --exact` passes repeatedly without leaving a running descendant."
- ledger: {"activeMs":28523,"agent":"gpt-6.2-sol","at":"2026-12-10T23:08:47.523Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-21e09e81-S1/verifier-test-readiness","wallMs":28523}
- shipped-in: `980c9ad0fde1`

## acceptance

- `cargo test --manifest-path core/Cargo.toml --locked --release --test engine_trust_spec -- --test-threads=1` passes all seven scenarios including the ownership and cleanup assertions.
- `cargo test --manifest-path core/Cargo.toml --locked --release --test engine_trust_spec -- a_reparented_verifier_descendant_is_claimed_after_root_exit --exact` passes repeatedly without leaving a running descendant.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:04:26.030Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-21e09e81-all/verifier-test-readiness"}
