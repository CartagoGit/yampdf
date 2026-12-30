---
id: x-60dbbfd4
title: "Keep a fitted PDF page aligned through viewport geometry changes"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T23:17:12.881Z
---

# x-60dbbfd4 — Keep a fitted PDF page aligned through viewport geometry changes

## goal

Preserve the selected local PDF page and its top edge after fitting.

## why

The compiled Studio reader in CI selected page three after fitting page two.

## non-goals

- Changing raster fidelity
- Relaxing existing tolerances

## slices

- global_gate: none

### S1 — Verify page placement against the actual viewport
- **Status**: review
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/docs/tests/reader.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/reader.spec.ts -t "the compiled CLI studio"` and verify the selected page stays aligned."
- shipped-in: `a62db5573725`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Run `bun test apps/docs/tests/reader.spec.ts -t "the compiled CLI studio"` and verify the selected page stays aligned.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":230636,"agent":"gpt-6.2-astra","at":"2026-12-30T23:17:23.670Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-60dbbfd4-all/page-fit-alignment","wallMs":230636}
