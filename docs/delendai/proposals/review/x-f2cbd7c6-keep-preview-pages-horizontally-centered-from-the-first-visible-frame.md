---
id: x-f2cbd7c6
title: "Keep Preview pages horizontally centered from the first visible frame"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:49:51.896Z
---

# x-f2cbd7c6 — Keep Preview pages horizontally centered from the first visible frame

## goal

Align draft paper and fitted PDF surfaces with the visible viewport throughout initial load, source edits and template changes.

## why

A document can fit the viewer and still flash against the left edge before centering. The previous gallery regression only compared containment on one frame.

## non-goals

- Keep the PDF bytes, print styles and explicit manual zoom semantics intact.

## slices

- global_gate: none

### S1 — Keep first and settled frame centering consistent
- **Status**: review
- **DependsOn**: [x-1abf932e, x-6e8cba11, x-9c311ab3]
- **Files**: `apps/docs/tests/gallery-selection.spec.ts`, `apps/preview/src/browser/browser-preview.model.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/src/client/components/pdf-viewer.controller.ts`
- **Gate**: type
- **Decisions**: Check the visible content box and first raster in Chromium. Keep layout independent from raster refreshes.
- acceptance:
  - "Run `bun test apps/docs/tests/gallery-selection.spec.ts` with delayed PDFs, desktop and narrow viewports."
  - "Run `bun test apps/preview/tests/viewer-layout.spec.ts` and `bun run validate`."
- shipped-in: `a862b09f57aa`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/gallery-selection.spec.ts` with delayed PDFs, desktop and narrow viewports.
- Run `bun test apps/preview/tests/viewer-layout.spec.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":180000,"agent":"gpt-6.3-astra","at":"2026-12-30T20:49:59.072Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f2cbd7c6-all/viewer-center","wallMs":180000}
