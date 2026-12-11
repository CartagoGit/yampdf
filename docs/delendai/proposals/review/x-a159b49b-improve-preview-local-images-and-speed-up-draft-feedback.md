---
id: x-a159b49b
title: "Improve Preview local images and speed up draft feedback"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:28:52.325Z
---

# x-a159b49b — Improve Preview local images and speed up draft feedback

## goal

Adding local images is discoverable, durable across reload and clear about partial failures. A burst of editing produces a single up-to-date draft request sooner.

## why

The image picker reports failures inside the unrelated preset manager, and added images can exceed the restore budget or disappear during empty-workspace startup. Editing also waits a full second before sending a draft request.

## non-goals

- Keep final PDF commit and viewer identity rules. Retain the current bounded local raster archive and offline runtime.

## slices

- global_gate: none

### S1 — Fix media imports and reduce draft response latency
- **Status**: pending
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/media.ui.ts`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/src/features/data/data-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/devtools-target.helper.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: e2e
- **Decisions**: Provide a visible image picker and drop zone, localized partial results and an archive progress indicator. Use one bounded archive model for import and reload. Coordinate shared archive reads and writes across tabs and preserve both successful imports and same-tab template identity. Keep the 450 millisecond draft debounce, coalescing and stale-request cancellation.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern "local images show|live preview batches|concurrent image imports from two tabs"` proves reload, partial import, quota failure, concurrent archive preservation and one request for the latest draft."
  - "`bun test apps/preview/tests/sdk-media.spec.ts` and `bun run typecheck` pass."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @b1da9f5
- criterion-evidence: 2 fail apps/preview/tests/sdk-media.spec.ts @b1da9f5
- ledger: {"activeMs":129649,"agent":"gpt-6.2-sol","at":"2026-12-11T08:00:52.649Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a159b49b-S1/improve-preview-media-and-draft-responsiveness","wallMs":1812649}
- shipped-in: `e0fa8f8a8561`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "local images show|live preview batches|concurrent image imports from two tabs"` proves reload, partial import, quota failure, concurrent archive preservation and one request for the latest draft.
- `bun test apps/preview/tests/sdk-media.spec.ts` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:28:56.025Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a159b49b-all/preview-media-and-latency"}
