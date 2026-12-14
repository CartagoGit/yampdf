---
id: c-97a0a9a6
title: "c-222078ef S1 follow-up: Upgrade serde_json to the RustSec patched release"
kind: chore
status: ready
type: proposal
track: security
date: 2026-12-13
follows: c-222078ef S1
---

# c-97a0a9a6 — c-222078ef S1 follow-up: Upgrade serde_json to the RustSec patched release

## goal

Meet the criteria mai-code-2-flash found unmet in c-222078ef S1:

- `cargo tree --locked --manifest-path core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.: the literal command fails with `manifest path core/Cargo.toml does not exist`; the manifest was renamed to product/yampdf/core/Cargo.toml. The equivalent real-path run resolves only serde_json v1.0.157, so the upgrade itself holds but the acceptance path is stale
- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.: the literal command fails on the same removed core/Cargo.toml path; cargo check --locked --all-targets on product/yampdf/core/Cargo.toml exited 0

## why

The review of c-222078ef S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-222078ef: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Upgrade serde_json to the RustSec patched release
- **Status**: pending
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157."
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0."

## acceptance

- `cargo tree --locked --manifest-path core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.
- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.
- `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde_json` resolves only serde_json 1.0.157.
- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0.
