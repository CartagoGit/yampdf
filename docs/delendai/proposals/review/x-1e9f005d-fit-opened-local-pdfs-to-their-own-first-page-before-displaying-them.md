---
id: x-1e9f005d
title: "Fit opened local PDFs to their own first page before displaying them"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:54:50.519Z
---

# x-1e9f005d — Fit opened local PDFs to their own first page before displaying them

## goal

Center local landscape or portrait files on the first frame even after a manual zoom or while the draft iframe owns the viewer.

## why

A 390px phone opening a landscape original after a portrait contract inherits the previous scale and shows a 458px canvas in a 348px viewer.

## non-goals

- Preserve existing explicit zoom controls, PDF contents and local file privacy.

## slices

- global_gate: none

### S1 — Use the actual visible viewport to fit local files and test their first visible frame
- **Status**: review
- **DependsOn**: [x-f2cbd7c6, x-1abf932e, x-9c311ab3]
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/docs/tests/gallery-selection.spec.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/local-pdf-open.ui.ts`
- **Gate**: type
- **Decisions**: Route first-page placement through the existing PDF layout. Do not rely on a delayed repaint or download local bytes.
- acceptance:
  - "Run `bun test apps/docs/tests/gallery-selection.spec.ts` with a real local PDF from a portrait and draft context."
  - "Run `bun run validate` and the targeted native local PDF checks."
- shipped-in: `39fb96e79c08`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/gallery-selection.spec.ts` with a real local PDF from a portrait and draft context.
- Run `bun run validate` and the targeted native local PDF checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":437282,"agent":"gpt-6.3-astra","at":"2026-12-30T20:54:57.444Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1e9f005d-all/local-fit","wallMs":437282}
