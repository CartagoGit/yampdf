---
id: f-e156104b
title: "Run PDF merge and repetition from the shared Pages viewer"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:25:00.528Z
---

# f-e156104b — Run PDF merge and repetition from the shared Pages viewer

## goal

Use the same lazy merge dialog and operation catalog in the browser edition and publish downloadable PDF results from the local Rust adapter.

## why

Static studio currently suppresses the catalog and merge control and exposes no way to repeat a PDF without a CLI server.

## non-goals

- Do not execute user-supplied server code on Pages or upload documents.
- Do not represent browser operations as executions of installed SDKs.

## slices

- global_gate: none

### S1 — Connect file selection, operations and viewer to the shared browser adapter
- **Status**: review
- **DependsOn**: [x-ccee571e, x-971e4393]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/server/build.script.ts`, `new:apps/docs/tests/studio-operations.spec.ts`, `apps/docs/tests/studio-startup.spec.ts`
- **Gate**: type
- **Decisions**: Load the merge dialog only on demand. Use bounded worker execution and pass the resulting PDF through the viewer with original bytes available for download. Preserve CLI behavior.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-operations.spec.ts apps/docs/tests/studio-startup.spec.ts` with a compiled adapter and verify actual output, cancellation, and lazy loading."
  - "Run `bun run validate` successfully."
- shipped-in: `5ee9c91d86b1`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/studio-operations.spec.ts apps/docs/tests/studio-startup.spec.ts` with a compiled adapter and verify actual output, cancellation, and lazy loading.
- Run `bun run validate` successfully.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":277197,"agent":"gpt-6.3-astra","at":"2026-12-30T23:25:06.008Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-e156104b-all/studio-operations","wallMs":3157197}
