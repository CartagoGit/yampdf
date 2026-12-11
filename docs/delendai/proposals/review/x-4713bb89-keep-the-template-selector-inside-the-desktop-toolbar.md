---
id: x-4713bb89
title: "Keep the template selector inside the desktop toolbar"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:21:07.291Z
---

# x-4713bb89 — Keep the template selector inside the desktop toolbar

## goal

Keep the template selection and Render PDF controls distinct when the toolbar has limited width.

## why

The settled 1280px toolbar in exact GitHub run 48832822185 had a template control right edge of 442.765625 and a Render PDF left edge of 430.5. The inner selector retained a fixed minimum even after its flex parent narrowed.

## non-goals

- Keep the toolbar controls, template content and current visual assertions intact.

## slices

- global_gate: none

### S1 — Let the template field shrink within the toolbar
- **Status**: pending
- **Files**: `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Allow the shell to shrink within its flex field while the render control remains fixed. Reproduce the overflow with a 160px field budget in the browser, assert real bounding boxes, then restore style attributes and retain existing toolbar/gallery assertions.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px."
  - "`bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite certifies the real runner layout."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @157606e
- ledger: {"activeMs":44683,"agent":"gpt-6.2-sol","at":"2026-12-11T17:26:47.683Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4713bb89-S1/prevent-template-toolbar-overlap","wallMs":44683}
- shipped-in: `b7356c6a9788`

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px.
- `bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite certifies the real runner layout.
