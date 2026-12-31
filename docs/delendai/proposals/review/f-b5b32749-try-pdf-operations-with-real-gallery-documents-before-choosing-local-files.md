---
id: f-b5b32749
title: "Try PDF operations with real gallery documents before choosing local files"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:31:47.542Z
---

# f-b5b32749 — Try PDF operations with real gallery documents before choosing local files

## goal

Let readers select merge and repeat without a surprise dialog. Offer a deliberate example action that uses verified gallery PDFs in the browser.

## why

Choosing an operation currently interrupts browsing and asks for files even when Preview already ships suitable examples.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Reuse checked gallery bytes in the offline PDF tools and keep file intake explicit
- **Status**: review
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/browser/gallery-pdf.service.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/docs/tests/studio-operations.spec.ts`, `apps/docs/src/server/studio-pdf.service.ts`
- **Gate**: type
- **Decisions**: Read the existing manifest and run the actual WebAssembly operations. Preserve local input and cancel stale work.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-operations.spec.ts` with the browser WASM binary and verify page counts and downloads."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `796dd29012a9`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/studio-operations.spec.ts` with the browser WASM binary and verify page counts and downloads.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":382414,"agent":"gpt-6.3-astra","at":"2026-12-31T04:31:52.065Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-b5b32749-all/sample-tools","wallMs":1009414}
