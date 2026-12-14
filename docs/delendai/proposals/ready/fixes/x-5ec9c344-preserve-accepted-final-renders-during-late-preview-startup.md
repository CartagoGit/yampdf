---
id: x-5ec9c344
title: "Preserve accepted final renders during late Preview startup"
kind: fix
status: ready
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:47:41.869Z
---

# x-5ec9c344 — Preserve accepted final renders during late Preview startup

## goal

Prevent Preview's delayed capability initialization from cancelling an already accepted user render, while preserving cancellation caused by later user edits or replacement renders.

## why

A deterministic browser probe delayed `/api/capabilities`, started an opted-in 200,000-repeat file-backed render while that request was pending, and released startup. The final render request began at CDP 304 ms and was aborted at 472 ms when startup resumed into `scheduleProjectionValidation(false)` and `previewCommand.cancelPending()`. No publication or session resulted and the UI remained Rendering. The same 400,000-page worker output is fast in direct renderer testing; this is a Preview startup ownership race, not a worker throughput limit. The race follows the file-backed range feature in f-e1e537b6.

## non-goals

- Do not weaken intentional cancellation when the user edits inputs or replaces the active final render.
- Do not change native rendering, file-backed publication, range bounds, or the large-output opt-in contract.

## slices

- global_gate: none

### S1 — Keep startup validation from cancelling an accepted render
- **Status**: pending
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: The focused delayed-capabilities regression is the acceptance for this startup race. The original 400,000-page viewer test and its assertions remain unchanged; a later run on exact source passed 1/33 in 10.8 seconds, but does not hold capabilities during startup and is supporting independent evidence only. The earlier CDP timeout was not reproducible in that later run.
- acceptance:
  - "bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'late capability startup preserves an accepted file-backed render' passes with capabilities held while the user render starts, request signal remains live, user-entered values survive startup, and publication succeeds."
  - "bun test apps/preview/tests/preview-command-timing.spec.ts apps/preview/tests/preview-ui.unit.spec.ts --bail passes and existing cancellation/source ownership behavior remains intact."
  - "bun run typecheck and bun run validate pass."

## acceptance

- bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'late capability startup preserves an accepted file-backed render' passes with capabilities held while the user render starts, request signal remains live, user-entered values survive startup, and publication succeeds.
- bun test apps/preview/tests/preview-command-timing.spec.ts apps/preview/tests/preview-ui.unit.spec.ts --bail passes and existing cancellation/source ownership behavior remains intact.
- bun run typecheck and bun run validate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:47:50.880Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-5ec9c344-all/preserve-render-during-capability-startup"}
