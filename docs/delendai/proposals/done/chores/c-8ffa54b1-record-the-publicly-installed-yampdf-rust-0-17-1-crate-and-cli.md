---
id: c-8ffa54b1
title: "Record the publicly installed YamPdf Rust 0.17.1 crate and CLI"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:05:23.999Z
shipped-in:
  - "7b813aa8ad4b13a7eece71c0123f3429c9c537fa"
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
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/crates-public-0.17.1.md`
- **Gate**: none
- **Decisions**: Reuse the exact crates.io recorder to verify the promoted package source and workflow attempt, public archive hash and standalone CLI proof. Preserve previous receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-crates.script.ts --candidate=DIR --tag=core/v0.17.1 --promotion=89 --workflow-promotion=89 --run=52190782222 --attempt=1 --record` and verify the hosted proof and local ledger."
  - "Run `bun run validate` and confirm earlier Rust and other ecosystem publication receipts are preserved."
- shipped-in: `9c61ac021557`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7b813aa8ad4b, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 2/2: (1) Criterion 1: Public crate 0.17.1 matches 436024 bytes and SHA256 a4ea5eeca1961a891fbbc9a630a63cfbbe83e30fcb2f0358c37ae2406e0c887d on successful run 52190782222… (2) Criterion 2: Crates recorder tests passed and validate plus public-distribution-matrix evidence confirm the existing ecosystem receipts remain intact. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun tools/scripts/release/engine/record-crates.script.ts --candidate=DIR --tag=core/v0.17.1 --promotion=89 --workflow-promotion=89 --run=52190782222 --attempt=1 --record` and verify the hosted proof and local ledger.
- Run `bun run validate` and confirm earlier Rust and other ecosystem publication receipts are preserved.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":93085,"agent":"gpt-6.2-sol","at":"2026-12-28T00:05:30.268Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-8ffa54b1-all/record-crates-0-17-1-public-proof","wallMs":93085}
