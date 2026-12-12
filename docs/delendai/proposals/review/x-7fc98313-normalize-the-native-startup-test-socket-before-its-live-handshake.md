---
id: x-7fc98313
title: "Normalize the native startup test socket before its live handshake"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T09:09:46.478Z
---

# x-7fc98313 — Normalize the native startup test socket before its live handshake

## goal

Make the existing owned startup fixture use blocking reads with explicit deadlines after accepting the observer connection.

## why

The f-e70bcb91 S7 exact hosted native-consumer run 48955820789 at f7ee615a failed on macOS ARM64 when the live fixture challenge read returned immediate WouldBlock (35). The listener is intentionally nonblocking, and an accepted stream may inherit that mode on BSD-derived systems.

## non-goals

- Do not change production startup, renderer process ownership, or Preview behavior.
- Do not declare additional S7 platform coverage before an exact hosted pass.

## slices

- global_gate: none

### S1 — Use deadline-bound blocking reads on the accepted fixture socket
- **Status**: review
- **Files**: `product/yampdf/core/tests/engine_startup_spec.rs`
- **Gate**: e2e
- **Decisions**: Keep the listener nonblocking so acceptance and host liveness remain bounded. Set blocking mode explicitly on the accepted fixture socket before using read deadlines. Preserve the PID/profile handshake, RENDER_TIMEOUT, owned connection exit, and owned profile cleanup checks. Exercise the normalization against a forcibly nonblocking accepted socket on Linux.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1 --nocapture` passes the existing owned startup proof and the forced-nonblocking Linux regression control."
  - "`bun run validate` passes. Record local Linux evidence separately from hosted platform coverage."
- ledger: {"activeMs":141581,"agent":"gpt-6.2-sol","at":"2026-12-12T09:14:36.581Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-7fc98313-S1/normalize-the-native-startup-test-socket-before","wallMs":141581}
- shipped-in: `49e453919fe3`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1 --nocapture` passes the existing owned startup proof and the forced-nonblocking Linux regression control.
- `bun run validate` passes. Record local Linux evidence separately from hosted platform coverage.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T09:09:51.892Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-7fc98313-all/work"}
