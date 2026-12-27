---
id: x-3f491aa6
title: "Open local PDF files directly in the Preview reader"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:42:36.358Z
---

# x-3f491aa6 — Open local PDF files directly in the Preview reader

## goal

Give visitors an obvious local-file reader path independent of PDF generation and merging.

## why

Preview has a virtualized PDF.js reader and a PDF merge picker, but a user cannot open one PDF to use the reader on that document.

## non-goals

- Do not upload local documents or pass them to the render, merge or publication commands. Do not mix local file viewing with an acknowledged generated PDF.

## slices

- global_gate: none

### S1 — Open and read a private local PDF through the existing viewer
- **Status**: pending
- **Files**: `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/preview/tests/reader.spec.ts` and verify valid local bytes use the existing virtualized view; invalid or superseded input preserves the last usable document."
  - "Run the focused browser test in `bun test apps/preview/tests/preview.spec.ts` and verify a local picker opens a real PDF without issuing a render or upload call, marks the active source, and preserves the generated final document for explicit return."
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @ae2f1df
- criterion-evidence: 2 pass apps/preview/tests/preview.spec.ts @ae2f1df

## acceptance

- Run `bun test apps/preview/tests/reader.spec.ts` and verify valid local bytes use the existing virtualized view; invalid or superseded input preserves the last usable document.
- Run the focused browser test in `bun test apps/preview/tests/preview.spec.ts` and verify a local picker opens a real PDF without issuing a render or upload call, marks the active source, and preserves the generated final document for explicit return.
