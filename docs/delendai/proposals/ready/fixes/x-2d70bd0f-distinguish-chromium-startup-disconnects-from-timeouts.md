---
id: x-2d70bd0f
title: "distinguish Chromium startup disconnects from timeouts"
kind: fix
status: ready
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:33:37.580Z
---

# x-2d70bd0f — distinguish Chromium startup disconnects from timeouts

## goal

Make Chromium startup failures truthful and bounded by distinguishing process disconnects from deadline timeouts and applying one monotonic startup budget.

## why

RenderSession startup currently maps an exited Chromium stderr reader and a real startup deadline to the same RENDER_TIMEOUT, while TCP connect is outside one shared monotonic budget.

## non-goals

- No browser provisioning changes
- No user-document or raw-secret diagnostics
- No release workflow changes

## slices

- global_gate: none

### S1 — bounded Chromium startup diagnostics and deadline
- **Status**: pending
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/contract/errors_constant.rs`, `product/yampdf/core/tests/engine_startup_spec.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec` proves immediate process exit is diagnosed as engine unavailable with bounded sanitized detail, a silent process remains a timeout, and successful startup retains existing behavior; startup URL wait, TCP connect and handshake share one monotonic deadline."

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec` proves immediate process exit is diagnosed as engine unavailable with bounded sanitized detail, a silent process remains a timeout, and successful startup retains existing behavior; startup URL wait, TCP connect and handshake share one monotonic deadline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T20:33:43.591Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-2d70bd0f-all/chromium-startup-diagnostics"}
