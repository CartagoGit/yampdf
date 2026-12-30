---
id: f-19127985
title: "Compile SCSS and indented Sass locally in the Pages Preview editor"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:32:55.224Z
---

# f-19127985 — Compile SCSS and indented Sass locally in the Pages Preview editor

## goal

Use the same stylesheet selector and source diagnostics across Pages and CLI and allow real Sass editing without a local service.

## why

The static studio disables everything except CSS and would otherwise drop all styles. Edited templates need to keep their selected syntax and print only the latest successfully compiled document.

## non-goals

- No network imports or local file access, no server, no runtime dependency for CSS-only users. Keep Less disabled in static mode until browser isolation is verified.

## slices

- global_gate: none

### S1 — Compile SCSS and indented Sass locally in the Pages Preview editor
- **Status**: review
- **Files**: `apps/preview/src/browser/static-studio.service.ts`, `new:apps/preview/src/browser/studio-sass.worker.ts`, `new:apps/preview/src/browser/studio-style.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/playground.spec.ts`, `new:apps/docs/tests/studio-style.spec.ts`
- **Gate**: type
- **Decisions**: Bundle the pinned Dart Sass browser build only as a worker. Cancel stale compiles, limit time and size, preserve the draft and the existing print and original PDF boundary, and surface localized errors.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-style.spec.ts apps/docs/tests/playground.spec.ts` with real browser checks for styles, source updates, switching templates, and recovery after errors."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `7753bc00e858`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/studio-style.spec.ts apps/docs/tests/playground.spec.ts` with real browser checks for styles, source updates, switching templates, and recovery after errors.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":466562,"agent":"gpt-6.3-astra","at":"2026-12-30T18:33:00.641Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-19127985-all-G2/studio-styles","wallMs":466562}
