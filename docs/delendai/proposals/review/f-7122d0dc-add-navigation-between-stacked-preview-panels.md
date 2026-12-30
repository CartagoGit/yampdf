---
id: f-7122d0dc
title: "Add navigation between stacked Preview panels"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:27:30.071Z
---

# f-7122d0dc — Add navigation between stacked Preview panels

## goal

Add keyboard-accessible Editor and Result shortcuts on stacked CLI and Pages Preview layouts.

## why

The PDF viewer can start below the mobile viewport, leaving its location unclear when editing.

## non-goals

- Changing desktop layout, PDF operations, or fullscreen viewer controls.

## slices

- global_gate: none

### S1 — Navigate directly between stacked Preview panels
- **Status**: review
- **Files**: `new:apps/preview/src/client/components/workspace-jump.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run the stacked panel shortcut case in `bun test apps/preview/tests/design.spec.ts` with Chromium at 320px, 390px, and desktop widths."
- shipped-in: `9284a58c1a63`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run the stacked panel shortcut case in `bun test apps/preview/tests/design.spec.ts` with Chromium at 320px, 390px, and desktop widths.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":557000,"agent":"gpt-6.2-sol","at":"2026-12-30T21:27:36.369Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-7122d0dc-all/stacked-preview-navigation","wallMs":2421000}
