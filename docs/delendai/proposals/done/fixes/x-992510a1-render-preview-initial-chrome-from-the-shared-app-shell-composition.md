---
id: x-992510a1
title: "Render Preview initial chrome from the shared app-shell composition"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T00:06:08.037Z
shipped-in:
  - "c92e0b8b4b9f"
---

# x-992510a1 — Render Preview initial chrome from the shared app-shell composition

## goal

Remove duplicate Preview bootstrap chrome by making the initial document use the same pure shared Preact composition as the runtime AppShell, while preserving a useful first paint and loopback route.

## why

apps/preview/public/index.html currently hardcodes the brand header, language/theme selects, and shell structure, then studio-controller.service.ts clears those children and replaces them with AppShellComponent. The two sources can drift in labels, accessibility, themes, and keyboard behavior.

## non-goals

- Do not eagerly load editor formatting, PDF viewer, or document JavaScript chunks for the initial chrome.
- Do not duplicate the shared header, preference controls, theme tokens, or locale dictionaries.
- Do not remove the usable loopback root route or its loading/error semantics.

## slices

- global_gate: none

### S1 — Make the Preview bootstrap and runtime chrome one composition
- **Status**: done
- **Files**: `apps/preview/public/index.html`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/styles/components/_app-shell.scss`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/app-header.component.tsx`, `libs/app-shell/preferences.component.tsx`, `apps/preview/package.json`, `bun.lock`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount."
  - "Scenario: `bun run validate` passes and the preview root response remains usable before hydration, with no duplicate header/selects/theme swatches after AppShell mounts."
- shipped-in: `c92e0b8b4b9f`
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-c960f67f
- review-log: requested_changes by mai-code-2-flash — C1 is the only unmet criterion. C2 validate PASS and the pair's loopback/server coverage ran; c92e0b8b4b9f is candidate but the actual merge delivery is a96213260 (both contain the stale bundle assertion).; unmet: Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. => The rerun executed54 tests across2 files and failed1 at preview.spec.ts:1183-1185: it expected app.js to contain "pdfjs", while candidate c92e0b8b4b9f intentionally moves the initial composition to the shared app shell and lazy chunks. The isolated pipe-holder test passed1/1 and validate passed, but C1's canonical-bundle assertion is contradictory to its own no-eager-PDF criterion and was not corrected in this delivery. The UI unit and server pair should be updated to assert no eager pdfjs/editor chunks and the shared header/control composition instead of expecting pdfjs in app.js.

## acceptance

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount.
- Scenario: `bun run validate` passes and the preview root response remains usable before hydration, with no duplicate header/selects/theme swatches after AppShell mounts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":2715570,"agent":"gpt-5.6-luna","at":"2026-12-15T00:06:13.292Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-992510a1-all/shared-preview-initial-chrome","wallMs":3500570}
