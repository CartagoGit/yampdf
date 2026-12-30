---
id: x-1abf932e
title: "Fit the gallery PDF before showing a selected template"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:18:24.232Z
---

# x-1abf932e — Fit the gallery PDF before showing a selected template

## goal

Show the selected template once at its fitted size and preserve its clean state.

## why

Switching templates can flash a browser draft before showing a clipped original.

## non-goals

- Changing native PDF generation

## slices

- global_gate: none

### S1 — Verify clean template selection and publish the fitted preview atomically
- **Status**: review
- **Files**: `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `new:apps/docs/tests/gallery-selection.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Exercise clean selection and the first visible original at mobile and desktop widths with `bun test apps/docs/tests/gallery-selection.spec.ts`."
- shipped-in: `e1ae16d9855e`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Exercise clean selection and the first visible original at mobile and desktop widths with `bun test apps/docs/tests/gallery-selection.spec.ts`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":727635,"agent":"gpt-6.2-astra","at":"2026-12-30T20:18:32.292Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-1abf932e-all/gallery-first-paint","wallMs":727635}
