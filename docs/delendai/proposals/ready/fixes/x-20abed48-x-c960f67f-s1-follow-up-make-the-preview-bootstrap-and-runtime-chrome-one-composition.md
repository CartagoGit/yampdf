---
id: x-20abed48
title: "x-c960f67f S1 follow-up: Make the Preview bootstrap and runtime chrome one composition"
kind: fix
status: ready
type: proposal
track: preview
date: 2026-12-15
follows: x-c960f67f S1
---

# x-20abed48 — x-c960f67f S1 follow-up: Make the Preview bootstrap and runtime chrome one composition

## goal

Meet the criteria gpt-5.6-luna found unmet in x-c960f67f S1:

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts: The no-eager-import claim is false for the current bundle: 450,302 bytes of pdfjs-dist are in the 2,060,615-byte initial bundle; static imports are at preview-command.service.ts:9 and pdfview.ui.ts:6. Add a real startup module-graph/network assertion and defer those imports.

## why

The review of x-c960f67f S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-c960f67f: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Make the Preview bootstrap and runtime chrome one composition
- **Status**: pending
- **Files**: `apps/preview/public/index.html`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/styles/components/_app-shell.scss`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/app-header.component.tsx`, `libs/app-shell/preferences.component.tsx`, `apps/preview/package.json`, `bun.lock`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts"

## acceptance

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts
