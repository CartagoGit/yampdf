---
id: f-babe42b4
title: "f-458c2f99 S7 follow-up: Add accessible ordered multi-PDF upload and drop to the preview"
kind: feat
status: review
type: proposal
track: pdf
date: 2026-12-13
follows: f-458c2f99 S7
---

# f-babe42b4 — f-458c2f99 S7 follow-up: Add accessible ordered multi-PDF upload and drop to the preview

## goal

Meet the criteria mai-code-2-flash found unmet in f-458c2f99 S7:

- `bun run test:preview` verifies picker and drop, page counts, keyboard and translated responsive controls, ordered PDF replacement, failure stability, retained editor and Summary state, and exact exports across two tabs.: suite bailed after 116 tests with a 5-second TypeScript file-entry typecheck timeout in sdk-language-files.spec.ts; Received null from spawnSync status
- `bun test apps/preview/tests/browser.spec.ts --bail` proves staged-order Go/.NET local merge examples, exact clipboard text, unique placeholders for ambiguous filenames, and preservation of render Summary and PDF publication identity across language changes and merge.: browser spec timed out at 1440px image optimization controls after 90000ms; 3 dangling Chrome processes were killed

## why

The review of f-458c2f99 S7 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-458c2f99: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Add accessible ordered multi-PDF upload and drop to the preview
- **Status**: review
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/media.ui.ts`, `new:apps/preview/src/client/pdf-merge.model.ts`, `apps/preview/src/client/pdfview.ui.ts`, `new:apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/pdf-merge-model.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/client/components/copy-code-control.component.tsx`, `apps/preview/src/client/copy-code.ui.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run test:preview` verifies picker and drop, page counts, keyboard and translated responsive controls, ordered PDF replacement, failure stability, retained editor and Summary state, and exact exports across two tabs. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/pdf-merge-model.spec.ts, apps/preview/tests/preview.spec.ts"
  - "`bun test apps/preview/tests/browser.spec.ts --bail` proves staged-order Go/.NET local merge examples, exact clipboard text, unique placeholders for ambiguous filenames, and preservation of render Summary and PDF publication identity across language changes and merge. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/pdf-merge-model.spec.ts, apps/preview/tests/preview.spec.ts"
- shipped-in: `1199d1a92f7c`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun run test:preview` verifies picker and drop, page counts, keyboard and translated responsive controls, ordered PDF replacement, failure stability, retained editor and Summary state, and exact exports across two tabs.
- `bun test apps/preview/tests/browser.spec.ts --bail` proves staged-order Go/.NET local merge examples, exact clipboard text, unique placeholders for ambiguous filenames, and preservation of render Summary and PDF publication identity across language changes and merge.
