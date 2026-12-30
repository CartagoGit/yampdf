---
id: x-fedec7d4
title: "Verify the twelve-label stock sheet against the rendered A4 page"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T15:20:44.973Z
---

# x-fedec7d4 — Verify the twelve-label stock sheet against the rendered A4 page

## goal

Check the real page count and paper size as well as fixed label dimensions.

## why

Preview CI still assumes an obsolete fractional grid spanning two pages, so it rejects the actual three by four die-cut stock.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Validate the physical sheet and guard its page count
- **Status**: review
- **DependsOn**: [f-fc33d192]
- **Files**: `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: type
- **Decisions**: Derive counts from the canonical registry and keep sample data synthetic. Preserve existing IDs.
- acceptance:
  - "Run `bun test apps/preview/tests/reader.spec.ts` and check label geometry through the real PDF engine."
- shipped-in: `8298971b7b72`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/reader.spec.ts` and check label geometry through the real PDF engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":132000,"agent":"gpt-6.3-astra","at":"2026-12-30T15:20:50.427Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-fedec7d4-all/sheet-geometry","wallMs":132000}
