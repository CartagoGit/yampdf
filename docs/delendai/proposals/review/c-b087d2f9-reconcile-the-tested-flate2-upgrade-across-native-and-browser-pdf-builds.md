---
id: c-b087d2f9
title: "Reconcile the tested flate2 upgrade across native and browser PDF builds"
kind: chore
status: review
type: proposal
track: core
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T02:32:34.355Z
---

# c-b087d2f9 — Reconcile the tested flate2 upgrade across native and browser PDF builds

## goal

Keep PDF compression dependencies consistent across the native core and browser adapter.

## why

Dependabot PR 132 updates the native lockfile alone. Both PDF implementations need a tested, locked dependency graph.

## non-goals

- Do not change the PDF API, publish packages or weaken dependency checks.

## slices

- global_gate: none

### S1 — Validate the two locked dependency graphs against native and WebAssembly consumers
- **Status**: review
- **Files**: `product/yampdf/core/Cargo.lock`, `product/yampdf/browser-wasm/Cargo.lock`
- **Gate**: type
- **Decisions**: Keep the SemVer-compatible manifest and integrate the exact Dependabot lock update. Resolve the matching browser graph with Cargo and verify WASM and native results.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and verify native compression consumers."
  - "Run `cargo build --locked --release --target wasm32-unknown-unknown --manifest-path product/yampdf/browser-wasm/Cargo.toml --lib` and test browser PDF operations."
  - "Run `bun run validate` and verify the lockfile changes are limited to the intended dependency graph."
- shipped-in: `a91d42d47228`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and verify native compression consumers.
- Run `cargo build --locked --release --target wasm32-unknown-unknown --manifest-path product/yampdf/browser-wasm/Cargo.toml --lib` and test browser PDF operations.
- Run `bun run validate` and verify the lockfile changes are limited to the intended dependency graph.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":437676,"agent":"gpt-6.3-astra","at":"2026-12-31T02:32:40.180Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-b087d2f9-all/flate-sync","wallMs":2039676}
