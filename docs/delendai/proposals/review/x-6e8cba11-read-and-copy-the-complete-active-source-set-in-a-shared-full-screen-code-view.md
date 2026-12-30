---
id: x-6e8cba11
title: "Read and copy the complete active source set in a shared full screen code view"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:11:46.764Z
---

# x-6e8cba11 — Read and copy the complete active source set in a shared full screen code view

## goal

Place icon-only copy and expand controls inside the source panel and display the complete multi-file export with syntax highlighting and independent copy controls.

## why

A code panel can hide its last lines and the separate toolbar detaches Copy from its source. Comparing three files requires switching tabs repeatedly.

## non-goals

- Do not edit document state, change clipboard content or require fullscreen permissions.

## slices

- global_gate: none

### S1 — Share one responsive code dialog between Preview and site code blocks
- **Status**: review
- **Files**: `new:libs/app-shell/code-focus.ui.ts`, `new:libs/app-shell/_code-focus.scss`, `libs/app-shell/code-panel.ui.ts`, `libs/app-shell/_code-panel.scss`, `apps/preview/src/client/components/copy-code-control.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/copy-code.ui.ts`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/styles/components/_summary.scss`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/code-panels.spec.ts`
- **Gate**: type
- **Decisions**: Use a native dialog opened on demand with the current source, wrap or scroll on small screens, retain selected file and keyboard focus when dismissed. Reuse shared clipboard, translations and highlighters and preserve ZIP download.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts` with Chromium and verify three files, exact clipboard text, dismissal, restored selection and mobile bounds."
  - "Run `bun run typecheck` and `bun run validate`. Check existing CLI copy behaviour and renderer controls remain available."
- shipped-in: `1664a7c75e5c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts` with Chromium and verify three files, exact clipboard text, dismissal, restored selection and mobile bounds.
- Run `bun run typecheck` and `bun run validate`. Check existing CLI copy behaviour and renderer controls remain available.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":986590,"agent":"gpt-6.3-astra","at":"2026-12-30T20:11:54.654Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6e8cba11-all/code-focus","wallMs":986590}
