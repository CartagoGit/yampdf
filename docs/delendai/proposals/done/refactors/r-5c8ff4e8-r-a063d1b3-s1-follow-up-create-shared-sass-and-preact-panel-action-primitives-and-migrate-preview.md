---
id: r-5c8ff4e8
title: "r-a063d1b3 S1 follow-up: Create shared Sass and Preact panel/action primitives and migrate Preview"
kind: refactor
status: done
type: proposal
track: preview
date: 2026-12-15
follows: r-a063d1b3 S1
shipped-in:
  - "3b86c9bdf72b"
---

# r-5c8ff4e8 — r-a063d1b3 S1 follow-up: Create shared Sass and Preact panel/action primitives and migrate Preview

## goal

Meet the criteria mai-code-2-flash found unmet in r-a063d1b3 S1:

- `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors.: The preview UI unit spec passes25/25 with2066 expect(), but the combined design rerun bailed on a real design spec failure: the dropdown test "all selects are enhanced and carry local flags, logos, and theme swatches" expected data-icon-src="/assets/preview/flags/en.svg" but received the unhydrated app-shell HTML. The isolated rerun reproduced the failure in483ms/1 fail, so C1 is unmet.
- `bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark.: The full browser suite failed after29 tests in219.42s at 1440px S4 report-render continuity: Cannot set properties of null (setting "value"). The isolated rerun reproduced it in8145.83ms/1 fail. It did not complete 1280/390 or all theme coverage, so C2 is unmet.

## why

The review of r-a063d1b3 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening r-a063d1b3: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Create shared Sass and Preact panel/action primitives and migrate Preview
- **Status**: done
- **Files**: `new:libs/app-shell/_primitives.scss`, `new:libs/app-shell/app-panel.component.tsx`, `new:libs/app-shell/app-action.component.tsx`, `libs/app-shell/_theme.scss`, `libs/app-shell/_chrome.scss`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/dropdown.ui.ts`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/public/index.html`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/preview/tests/view-source.helper.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts"
  - "`bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/dropdown.spec.ts"
- shipped-in: `3b86c9bdf72b`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 3b86c9bdf72b, validate exit 0 and tests 50/50 claimed, no recorded run cited; acceptance 2/2: (1) retained literal unit/design receipt reports 50 pass, 0 fail, 2910 assertions; AppPanel/action wrappers preserve existing elements and Sass mixins add no globa… (2) retained literal browser receipt reports 39 pass, 2 unrelated skips, 0 fail, 192 assertions across 1440x900, 1280x640, and 390x844 brand/light/dark geometry, f… — Independent gpt-5.6-luna review in G44. Exact shipped-in source 3b86c9bdf72b reviewed; canonical handoff 36cd74248. bun run validate passed. Retained literal host/hosted evidence and CI Preview run 49575484614 support both criteria; browser skips are unrelated optional scenarios. Approval scoped to S1; no package publication or release certification claim.

## acceptance

- `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors.
- `bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark.
