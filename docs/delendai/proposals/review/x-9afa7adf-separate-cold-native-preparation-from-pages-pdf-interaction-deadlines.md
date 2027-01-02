---
id: x-9afa7adf
title: "Separate cold native preparation from Pages PDF interaction deadlines"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T02:34:38.105Z
---

# x-9afa7adf — Separate cold native preparation from Pages PDF interaction deadlines

## goal

Run gallery rendering, print and WASM inspection tests reliably on clean checkouts.

## why

A fresh native engine build exhausted the 60 second studio browser deadline and left the generated site behind. The same issue can affect standalone worker inspection tests.

## non-goals

- Do not raise interaction budgets or require native builds for browser-only tests.

## slices

- global_gate: none

### S1 — Prepare only the PDF tools each browser scenario consumes before allocating its temporary site
- **Status**: review
- **Files**: `apps/docs/tests/browser-fixture.helper.ts`, `apps/docs/tests/studio-pdf.spec.ts`, `apps/docs/tests/gallery-selection.spec.ts`, `apps/docs/tests/studio-operations.spec.ts`, `apps/docs/tests/studio-print.spec.ts`, `libs/native/native.helper.ts`
- **Gate**: type
- **Decisions**: Share renderer preparation with the native helper. Retain the configured engine override semantics. Preserve the existing skip condition for browser operations and test-specific limits.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-pdf.spec.ts` from a checkout without native artifacts and confirm the test completes without orphaned sites."
  - "Run `bun test apps/docs/tests/gallery-selection.spec.ts apps/docs/tests/studio-print.spec.ts apps/docs/tests/studio-operations.spec.ts` with the WASM adapter, then verify the disabled scenario stays lazy."
  - "Run `bun run validate` and keep the interactive time limits unchanged."
- shipped-in: `d8452c93f7cb`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/studio-pdf.spec.ts` from a checkout without native artifacts and confirm the test completes without orphaned sites.
- Run `bun test apps/docs/tests/gallery-selection.spec.ts apps/docs/tests/studio-print.spec.ts apps/docs/tests/studio-operations.spec.ts` with the WASM adapter, then verify the disabled scenario stays lazy.
- Run `bun run validate` and keep the interactive time limits unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":389791,"agent":"gpt-6.3-astra","at":"2026-12-31T02:34:45.805Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9afa7adf-all/cold-studio","wallMs":389791}
