---
id: x-4641dff0
title: "Keep the Preview editor toolbar clear at desktop and mobile widths"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:34:41.210Z
shipped-in:
  - "a2d63af2cdf9fc9428381d03416327554dc973f1"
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
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @48c33a6
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @48c33a6
- review-log: approved by gpt-6-luna — verified at a2d63af2cdf9, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 3/3: (1) The full suite passed 20/20 with 647 expectations at 9e9d1eeba254ceb58bf1c7ff91c7b9e6e56c60b1, including the named toolbar scenario across 1440x900, 1280x800 a… (2) The proposal records the pre-fix geometry failure at 48c33a6. After the fix, the exact source's focused toolbar test passed 1/1 with 15 expectations, and the f… (3) Exact a2d `bun run validate` exited 0. Typecheck exited 0 on 9e9d1eeb and the replay proves relevant project, dependency and compiler inputs are byte-identical… — Independent review passed for the current delivery a2d63af2cdf9fc9428381d03416327554dc973f1. Exact a2d validation exited 0. The complete design suite 20/20 (647 expectations), named EN/ES geometry/keyboard scenario, and typecheck passed on 9e9d1eeba254ceb58bf1c7ff91c7b9e6e56c60b1; an exact source-identity replay proved a2d differs only by moving/updating this proposal metadata file, while all Preview code/tests, dependency locks/manifests, TS/compiler/build inputs, core and MCP manifest are byte-identical. Full suite/typecheck were not rerun at a2d. The pre-fix failure is recorded at 48c33a6. Exact a2d validate passed. Receipt: .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/preview-ui/x-4641-a2d-replay.md.
- review-attribution: gpt-6.2-sol from commit a2d63af2cdf9 names refs/heads/wip/implement/gpt-6.2-sol/x-4641dff0-S1/separate-editor-toolbar-controls (a2d63af2cdf9fc9428381d03416327554dc973f1), opened by gpt-6-luna

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` verifies pairwise separation and bounds of the actual rendered controls at 1440, 1280 and 390 CSS pixels in English and Spanish, with unchanged operation and template values and keyboard tab navigation.
- `bun test apps/preview/tests/design.spec.ts -t "editor heading, controls, tabs, and render" --bail` fails on the previous stylesheet with measured overlap and passes after the fix.
- `bun run typecheck` and `bun run validate` exit zero.
