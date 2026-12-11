---
id: x-4641dff0
title: "Keep the Preview editor toolbar clear at desktop and mobile widths"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:34:41.210Z
---

# x-4641dff0 — Keep the Preview editor toolbar clear at desktop and mobile widths

## goal

Keep the editor title, operation, template, render button and tab navigation visible and distinct while preserving existing document state and focus behavior.

## why

A real 1440 pixel render with the current stylesheet shows an editor icon at x28–50 and an Operation label at x36–73.28 with overlapping heights. At 390 pixels the existing second toolbar row crosses the tabs.

## non-goals

- Keep active operation and template values, explicit Empty behavior, and the viewer actions intact.

## slices

- global_gate: none

### S1 — Align visual and keyboard ordering using intrinsic responsive rows
- **Status**: pending
- **Files**: `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/styles/components/_editor.scss`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Use intrinsic rows with BEM elements. Keep heading, controls, and tabs in DOM and visual order. Allow the controls to wrap below the mobile threshold without affecting the viewer workbench alignment.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` verifies pairwise separation and bounds of the actual rendered controls at 1440, 1280 and 390 CSS pixels in English and Spanish, with unchanged operation and template values and keyboard tab navigation."
  - "`bun test apps/preview/tests/design.spec.ts -t "editor heading, controls, tabs, and render" --bail` fails on the previous stylesheet with measured overlap and passes after the fix."
  - "`bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @48c33a6
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @48c33a6
- ledger: {"activeMs":56992,"agent":"gpt-6.2-sol","at":"2026-12-11T18:45:41.992Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4641dff0-S1/separate-editor-toolbar-controls","wallMs":56992}
- shipped-in: `9e9d1eeba254`

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` verifies pairwise separation and bounds of the actual rendered controls at 1440, 1280 and 390 CSS pixels in English and Spanish, with unchanged operation and template values and keyboard tab navigation.
- `bun test apps/preview/tests/design.spec.ts -t "editor heading, controls, tabs, and render" --bail` fails on the previous stylesheet with measured overlap and passes after the fix.
- `bun run typecheck` and `bun run validate` exit zero.
