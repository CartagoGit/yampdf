---
id: c-8ffa54b1
title: "Record the publicly installed YamPdf Rust 0.17.1 crate and CLI"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:05:23.999Z
---

# c-8ffa54b1 — Record the publicly installed YamPdf Rust 0.17.1 crate and CLI

## goal

Record the public crate and standalone CLI consumer evidence from the certified crates.io workflow.

## why

The public 0.17.1 crate hash agrees with the exact certified candidate, and the protected workflow passed consumer render, merge and disconnected warm CLI checks. This establishes Rust as publicly installable in the release-wide matrix.

## non-goals

- No registry mutation, new component version or deployment.

## slices

- global_gate: none

### S1 — Record exact public Cargo consumer and standalone CLI qualification
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/crates-public-0.17.1.md`
- **Gate**: none
- **Decisions**: Reuse the exact crates.io recorder to verify the promoted package source and workflow attempt, public archive hash and standalone CLI proof. Preserve previous receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-crates.script.ts --candidate=DIR --tag=core/v0.17.1 --promotion=89 --workflow-promotion=89 --run=52190782222 --attempt=1 --record` and verify the hosted proof and local ledger."
  - "Run `bun run validate` and confirm earlier Rust and other ecosystem publication receipts are preserved."
- shipped-in: `9c61ac021557`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record-crates.script.ts --candidate=DIR --tag=core/v0.17.1 --promotion=89 --workflow-promotion=89 --run=52190782222 --attempt=1 --record` and verify the hosted proof and local ledger.
- Run `bun run validate` and confirm earlier Rust and other ecosystem publication receipts are preserved.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":93085,"agent":"gpt-6.2-sol","at":"2026-12-28T00:05:30.268Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-8ffa54b1-all/record-crates-0-17-1-public-proof","wallMs":93085}
