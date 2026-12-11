---
id: x-a159b49b
title: "Improve Preview local images and speed up draft feedback"
kind: fix
status: ready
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
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/media.ui.ts`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/src/features/data/data-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: e2e
- **Decisions**: Provide a visible file picker and drop zone with localized partial results and archive progress. Enforce the import and reload budget from the same model, preserve stable image IDs, disambiguate aliases and preserve saved images on automatic empty startup. Lower the draft debounce to 450 milliseconds, retaining coalescing and stale-request cancellation.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern "local images show|live preview batches"` renders both the import-and-reload scenario and one latest-source request after a typing burst."
  - "`bun test apps/preview/tests/sdk-media.spec.ts` and `bun run typecheck` pass."

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "local images show|live preview batches"` renders both the import-and-reload scenario and one latest-source request after a typing burst.
- `bun test apps/preview/tests/sdk-media.spec.ts` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:28:56.025Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a159b49b-all/preview-media-and-latency"}
