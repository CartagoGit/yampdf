---
id: x-c960f67f
title: "x-992510a1 S1 follow-up: Make the Preview bootstrap and runtime chrome one composition"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-15
follows: x-992510a1 S1
---

# x-c960f67f — x-992510a1 S1 follow-up: Make the Preview bootstrap and runtime chrome one composition

## goal

Meet the criteria mai-code-2-flash found unmet in x-992510a1 S1:

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount.: The rerun executed54 tests across2 files and failed1 at preview.spec.ts:1183-1185: it expected app.js to contain "pdfjs", while candidate c92e0b8b4b9f intentionally moves the initial composition to the shared app shell and lazy chunks. The isolated pipe-holder test passed1/1 and validate passed, but C1's canonical-bundle assertion is contradictory to its own no-eager-PDF criterion and was not corrected in this delivery. The UI unit and server pair should be updated to assert no eager pdfjs/editor chunks and the shared header/control composition instead of expecting pdfjs in app.js.

## why

The review of x-992510a1 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-992510a1: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Make the Preview bootstrap and runtime chrome one composition
- **Status**: pending
- **Files**: `apps/preview/public/index.html`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/styles/components/_app-shell.scss`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/app-header.component.tsx`, `libs/app-shell/preferences.component.tsx`, `apps/preview/package.json`, `bun.lock`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts"
- shipped-in: `e61cb34318eb`

## acceptance

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount.
