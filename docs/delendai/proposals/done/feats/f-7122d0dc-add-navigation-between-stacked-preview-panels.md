---
id: f-7122d0dc
title: "Add navigation between stacked Preview panels"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:27:30.071Z
shipped-in:
  - "9284a58c1a637f370fa1c34fa6466e99dbc3df4f"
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
- **Status**: done
- **Files**: `new:apps/preview/src/client/components/workspace-jump.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run the stacked panel shortcut case in `bun test apps/preview/tests/design.spec.ts` with Chromium at 320px, 390px, and desktop widths."
- shipped-in: `9284a58c1a63`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 9284a58c1a63, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Matching source typecheck and current validate passed. (2) Stacked shortcut browser scenario passed 29 assertions at 320, 390, 960, 961 and 1440 widths; focus moved without changing the URL. — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on c5fdc39b4 for viewer and 57664d890 for Downloads. Retained local test results. No public mutation.

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run the stacked panel shortcut case in `bun test apps/preview/tests/design.spec.ts` with Chromium at 320px, 390px, and desktop widths.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":557000,"agent":"gpt-6.2-sol","at":"2026-12-30T21:27:36.369Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-7122d0dc-all/stacked-preview-navigation","wallMs":2421000}
