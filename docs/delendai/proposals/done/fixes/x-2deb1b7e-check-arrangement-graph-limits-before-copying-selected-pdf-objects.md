---
id: x-2deb1b7e
title: "Check arrangement graph limits before copying selected PDF objects"
kind: fix
status: done
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T22:35:40.748Z
shipped-in:
  - "f03df7b9956aa0e7d474dc40ff1c71b9f24b081e"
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
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/page_arrangement_spec.rs`
- **Gate**: type
- **Decisions**: Share the graph estimator with the existing merge policy, account for the inherited key and value cost before materializing any patch, move the selected objects, and retain final output validation.
- acceptance:
  - "Run `cargo test --locked --test page_arrangement_spec` from Core including inherited resources, cumulative graph limits, duplicate selections and rotations."
  - "Run `cargo test --locked --lib pdf::pdf_service`, `bun run validate` and `git diff --check`."
- shipped-in: `b9105663a88b`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f03df7b9956a, validate exit 0 and tests 36/36 claimed, no recorded run cited; acceptance 2/2: (1) Cargo integration suite passed 8/8, covering inherited resources, cumulative limits, duplicate selections, and rotations. (2) Core library suite passed 28/28; validate passed and git diff --check passed for shipped commit b9105663a88b. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: arrange-preflight-rust.log (28 unit and 8 integration), arrange-preflight-gate.log

## acceptance

- Run `cargo test --locked --test page_arrangement_spec` from Core including inherited resources, cumulative graph limits, duplicate selections and rotations.
- Run `cargo test --locked --lib pdf::pdf_service`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":323926,"agent":"gpt-6.3-astra","at":"2027-01-01T22:35:46.884Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-2deb1b7e-all/arrange-preflight","wallMs":323926}
