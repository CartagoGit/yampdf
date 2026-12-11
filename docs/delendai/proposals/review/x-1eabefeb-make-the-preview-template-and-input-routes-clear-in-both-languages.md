---
id: x-1eabefeb
title: "Make the Preview template and input routes clear in both languages"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:49:50.647Z
---

# x-1eabefeb — Make the Preview template and input routes clear in both languages

## goal

Clarify which interface starts from a template, opens the template library, describes operation fields, edits data, or renders the final PDF.

## why

Native browser QA observed that Template and Templates appeared next to each other even though they are separate actions. Inputs showed capability metadata while data editing lived in the Data tab. The final control was an icon whose accessible name did not clearly describe publication.

## non-goals

- Preserve output, accessibility and existing toolbar geometry. No extra menus, engine changes or duplicated state.

## slices

- global_gate: none

### S1 — Use task-specific labels from the existing EN/ES dictionary
- **Status**: pending
- **Files**: `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/operation-workspace.ui.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Distinguish Starting template from Library, Fields from editable Data, and give the existing render affordance a final PDF name. Keep the compact icon where product geometry requires it and verify both languages through the real responsive toolbar.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/design.spec.ts --bail` proves copy, accessibility and native responsive layout."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @c034da4
- ledger: {"activeMs":697793,"agent":"gpt-6.2-sol","at":"2026-12-11T20:57:02.793Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1eabefeb-S1/clarify-template-input-and-render-actions","wallMs":2529793}
- shipped-in: `dd34db28a340`

## acceptance

- `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/design.spec.ts --bail` proves copy, accessibility and native responsive layout.
- `bun run typecheck` and `bun run validate` exit 0.
