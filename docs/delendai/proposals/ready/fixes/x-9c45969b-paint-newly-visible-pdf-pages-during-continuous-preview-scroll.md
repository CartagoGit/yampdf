---
id: x-9c45969b
title: "Paint newly visible PDF pages during continuous preview scroll"
kind: fix
status: ready
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:49:04.814Z
---

# x-9c45969b — Paint newly visible PDF pages during continuous preview scroll

## goal

Render newly visible pages during a continuous scroll instead of waiting for the user to pause.

## why

The scroll handler schedules a 50 ms render by clearing the prior timer on each animation frame. Scroll events every frame continually postpone that render, leaving a newly visible page blank until input pauses. The idle raster upgrade and bounded window already serve separately.

## non-goals

- No change to the nine-canvas retention bound, PDF bytes, lazy page-window size, or ruler/zoom geometry.

## slices

- global_gate: none

### S1 — Coalesce sustained scroll without deferring work until idle
- **Status**: pending
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Allow one pending window timer, target the latest viewport when it fires, and preserve the current raster while work is in flight. Keep the separate crisp idle pass and revision cancellation on page/source changes.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll`; demonstrate a newly exposed page paints before uninterrupted scroll ends, retained canvases stay painted on reverse scroll, and the 2000-page raster window stays bounded."
  - "Run `bun run typecheck` and `bun run validate`."

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll`; demonstrate a newly exposed page paints before uninterrupted scroll ends, retained canvases stay painted on reverse scroll, and the 2000-page raster window stays bounded.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:49:12.821Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9c45969b-all/preview-continuous-scroll"}
