---
id: f-1fa01d82
title: "Use the shared PDF viewer for native gallery output on Pages and align fit commands to the active sheet"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:42:32.287Z
---

# f-1fa01d82 — Use the shared PDF viewer for native gallery output on Pages and align fit commands to the active sheet

## goal

Ship verified native example PDFs from the release build and reuse the CLI viewer and export controls on Pages until a document changes. Align fitted pages with the top of the viewport while preserving manual zoom and local PDF handling.

## why

The static studio shows an HTML iframe instead of the rendered PDF, loses page controls and keeps the previous vertical offset when fitting a page.

## non-goals

- Never send edits or private documents to a remote renderer. No server dependency or binary checked into Git.

## slices

- global_gate: none

### S1 — Render built-ins with Rust and preserve active-page identity across browser and CLI fit actions
- **Status**: review
- **DependsOn**: [v-1c711333]
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/browser.spec.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/src/server/build.script.ts`, `new:apps/docs/src/server/studio-pdf.service.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/i18n.ui.ts`, `new:apps/preview/src/browser/gallery-pdf.service.ts`, `new:apps/docs/tests/studio-pdf.spec.ts`, `apps/preview/src/browser/browser-preview.model.ts`
- **Gate**: type
- **Decisions**: Render the canonical HTML, styles and assets serially, derive the manifest from native inspection and content hashes, and invalidate bundled output on edits. Keep the existing browser draft for edits that require a native engine.
- acceptance:
  - "Run focused viewer tests in apps/preview/tests/browser.spec.ts and apps/docs/tests/reader.spec.ts, including fit on page two and local opening."
  - "Run `bun test apps/docs/tests/studio-pdf.spec.ts`, verify the deployed build path and check edit invalidation, export and template switch."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `2e90d21b0ac9`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run focused viewer tests in apps/preview/tests/browser.spec.ts and apps/docs/tests/reader.spec.ts, including fit on page two and local opening.
- Run `bun test apps/docs/tests/studio-pdf.spec.ts`, verify the deployed build path and check edit invalidation, export and template switch.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":693717,"agent":"gpt-6.3-astra","at":"2026-12-30T16:42:38.585Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-1fa01d82-all/studio-pdf","wallMs":693717}
