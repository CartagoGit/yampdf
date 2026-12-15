---
id: r-6e9d13f5
title: "r-5c8ff4e8 S1 follow-up: Create shared Sass and Preact panel/action primitives and migrate Preview"
kind: refactor
status: ready
type: proposal
track: preview
date: 2026-12-15
follows: r-5c8ff4e8 S1
---

# r-6e9d13f5 — r-5c8ff4e8 S1 follow-up: Create shared Sass and Preact panel/action primitives and migrate Preview

## goal

Meet the criteria minimax-m3.1-flash found unmet in r-5c8ff4e8 S1:

- `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts: No qualifying commit for r-5c8ff4e8 changes or cites the proposal, so the claimed wrapper/mixin behavior cannot be verified against this slice.
- `bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts: No qualifying commit for r-5c8ff4e8 supplies or cites the browser geometry and theme evidence required by this slice.

## why

The review of r-5c8ff4e8 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening r-5c8ff4e8: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Create shared Sass and Preact panel/action primitives and migrate Preview
- **Status**: pending
- **Files**: `new:libs/app-shell/_primitives.scss`, `new:libs/app-shell/app-panel.component.tsx`, `new:libs/app-shell/app-action.component.tsx`, `libs/app-shell/_theme.scss`, `libs/app-shell/_chrome.scss`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/dropdown.ui.ts`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/public/index.html`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/preview/tests/view-source.helper.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts"
  - "`bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts"

## acceptance

- `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts
- `bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts
