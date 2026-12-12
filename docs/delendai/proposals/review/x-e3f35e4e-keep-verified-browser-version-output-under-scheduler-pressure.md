---
id: x-e3f35e4e
title: "Keep verified browser version output under scheduler pressure"
kind: fix
status: review
type: proposal
track: core
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T23:48:16.510Z
---

# x-e3f35e4e — Keep verified browser version output under scheduler pressure

## goal

Remove the verifier's successful-output race while preserving bounded output, the launch deadline and cleanup of owned processes.

## why

The full PHP contract run under concurrent cold compilation sometimes rejected the exact checksum-verified Chromium binary with ENGINE_VERSION_MISMATCH and an empty reported version. The serial rerun passed. The verifier has a separate reader thread which can be cancelled after the child exits, before draining already buffered output, without marking the read as failed. Use deterministic synthetic output to exercise the repaired normal and interrupted paths.

## non-goals

- Keep pin, digest and version checks mandatory.
- Leave Windows process ownership to the native Windows qualification slice.

## slices

- global_gate: none

### S1 — Drain bounded verifier output with the child lifetime on Unix
- **Status**: pending
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`
- **Gate**: e2e
- **Decisions**: Use nonblocking reads on Unix in the existing child lifetime loop, with a bounded read per pipe and the same output caps. Drain any buffered bytes after the child exits and reject an incomplete read with an availability diagnostic. Keep scoped tree cleanup and preserve the existing non-Unix path until its native qualification.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib engine_manager_service` proves that a successfully exited child with a pending pipe can still deliver a verified version and bounded overflow is rejected."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec -- --test-threads=1` passes with timeout, corruption and descendant cleanup cases intact."
  - "`bun run validate` passes, and the pinned browser status reports the exact version in a local real-engine smoke."
- ledger: {"activeMs":680682,"agent":"gpt-6.2-sol","at":"2026-12-12T00:06:05.682Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e3f35e4e-S1/drain-verified-output-with-child-lifetime","wallMs":680682}
- shipped-in: `d4f43f3af936`

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib engine_manager_service` proves that a successfully exited child with a pending pipe can still deliver a verified version and bounded overflow is rejected.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec -- --test-threads=1` passes with timeout, corruption and descendant cleanup cases intact.
- `bun run validate` passes, and the pinned browser status reports the exact version in a local real-engine smoke.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T23:48:21.046Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e3f35e4e-all/keep-proven-browser-version-under-load"}
