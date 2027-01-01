---
id: x-2deb1b7e
title: "Check arrangement graph limits before copying selected PDF objects"
kind: fix
status: review
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T22:35:40.748Z
---

# x-2deb1b7e — Check arrangement graph limits before copying selected PDF objects

## goal

Avoid retaining a second unbudgeted copy of selected streams and inherited page dictionaries during page arrangement.

## why

December 31 audit Y11. Selection builds an entire clone and expands inherited dictionaries before enforcing the cumulative staging budget.

## non-goals

- No change to the PDF contract, supported page features or configured limits.

## slices

- global_gate: none

### S1 — Preflight inherited entries and transfer selected object ownership
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/page_arrangement_spec.rs`
- **Gate**: type
- **Decisions**: Share the graph estimator with the existing merge policy, account for the inherited key and value cost before materializing any patch, move the selected objects, and retain final output validation.
- acceptance:
  - "Run `cargo test --locked --test page_arrangement_spec` from Core including inherited resources, cumulative graph limits, duplicate selections and rotations."
  - "Run `cargo test --locked --lib pdf::pdf_service`, `bun run validate` and `git diff --check`."
- shipped-in: `b9105663a88b`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --locked --test page_arrangement_spec` from Core including inherited resources, cumulative graph limits, duplicate selections and rotations.
- Run `cargo test --locked --lib pdf::pdf_service`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":323926,"agent":"gpt-6.3-astra","at":"2027-01-01T22:35:46.884Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-2deb1b7e-all/arrange-preflight","wallMs":323926}
