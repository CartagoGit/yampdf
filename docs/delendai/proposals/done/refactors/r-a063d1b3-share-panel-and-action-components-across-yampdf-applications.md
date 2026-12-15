---
id: r-a063d1b3
title: "Share panel and action components across YamPdf applications"
kind: refactor
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.22
createdAt: 2026-12-14T23:27:41.834Z
shipped-in:
  - "1f6e8ff72aad"
---

# r-a063d1b3 — Share panel and action components across YamPdf applications

## goal

Give Preview, Docs, Downloads and Benchmarks one source for accessible panel and action primitives, using shared Preact components and Sass rules while preserving each application's layout and selectors.

## why

The public applications now share theme tokens, header, preferences, selectors and dropdown behavior, but Preview's panels and buttons and the public sites' note/card/action rules remain independent. Preferences also hardcodes the same accent colors already defined in the shared Sass theme. Shared components and rules should own these common structures so visual and accessibility fixes do not drift between applications.

## non-goals

- Do not change Preview's transparent workbench panels, their geometry, or their responsive layout.
- Do not rename existing classes, IDs, BEM names, or semantic elements used by UI code, CSS and tests; add shared primitives inside compatible wrappers.
- Do not add a high-contrast theme in this proposal. Once the current theme and swatch source is unified, track that separately across every theme registry and application.

## slices

- global_gate: none

### S1 — Create shared Sass and Preact panel/action primitives and migrate Preview
- **Status**: done
- **Files**: `new:libs/app-shell/_primitives.scss`, `new:libs/app-shell/app-panel.component.tsx`, `new:libs/app-shell/app-action.component.tsx`, `libs/app-shell/_theme.scss`, `libs/app-shell/_chrome.scss`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/dropdown.ui.ts`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/public/index.html`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/preview/tests/view-source.helper.ts`
- **Gate**: e2e
- **Decisions**: Use concrete AppPanel, AppActionLink and AppActionButton Preact wrappers with typed semantic elements and prop forwarding. Use the same Sass source for shared surface/action primitives and let app-specific classes provide geometry. Keep Preview .panel, .editor-panel, .result-panel, .panel-head, .panel-actions and #render selectors intact; preserve the transparent workbench. Store the existing three accent colors once as Sass custom-property tokens and resolve only the statically allowlisted brand/light/dark keys in preferences and dropdown code.
- acceptance:
  - "`bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark."
  - "`bun test apps/preview/tests/preview-ui.unit.spec.ts --bail` proves preference swatches resolve only brand/light/dark tokens from shared Sass and contain no duplicated accent hex values."
  - "`bun run typecheck` and `bun run validate` pass with shared Preview/AppShell source."
- shipped-in: `3063f073fb70`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- follow-up: r-5c8ff4e8
- review-log: requested_changes by mai-code-2-flash — C3 passed: preview-ui.unit25/25,2066 expect. C4 passed: typecheck0, validate PASS. S2 acceptance suite passed20/21,1 skip,272 expect. Objection is scoped to re-delivery3b86c9bdf72b7782420e81e0f548e66d508ef620: C1 design dropdown flag markup and C2 browser continuity null-value failure.; unmet: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors. => The preview UI unit spec passes25/25 with2066 expect(), but the combined design rerun bailed on a real design spec failure: the dropdown test "all selects are enhanced and carry local flags, logos, and theme swatches" expected data-icon-src="/assets/preview/flags/en.svg" but received the unhydrated app-shell HTML. The isolated rerun reproduced the failure in483ms/1 fail, so C1 is unmet.; unmet: `bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark. => The full browser suite failed after29 tests in219.42s at 1440px S4 report-render continuity: Cannot set properties of null (setting "value"). The isolated rerun reproduced it in8145.83ms/1 fail. It did not complete 1280/390 or all theme coverage, so C2 is unmet.
- review-attribution: gpt-6-luna from commit 3b86c9bdf72b names refs/heads/wip/create/gpt-6-luna/r-a063d1b3-all-G3/shared-ui-primitives (3b86c9bdf72b7782420e81e0f548e66d508ef620), opened by mai-code-2-flash

### S2 — Adopt shared panel/action primitives in Docs, Downloads and Benchmarks
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/docs/src/styles/base.scss`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/tests/studio.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/tests/downloads.spec.ts`, `apps/docs/tests/benchmarks.spec.ts`, `releases/components.json`, `releases/compatibility.json`, `libs/app-shell/app-panel.component.tsx`, `libs/app-shell/app-action.component.tsx`, `libs/app-shell/_chrome.scss`, `libs/app-shell/_primitives.scss`, `apps/preview/tests/preview-ui.unit.spec.ts`
- **Gate**: e2e
- **Decisions**: Migrate Docs, Downloads and Benchmarks inside existing .button, .note, card and downloads BEM selectors. Preserve semantic anchors/buttons, localized content, route behavior and app-specific dimensions. Add libs/app-shell as a Downloads productionInput and regenerate releases/compatibility.json with the release compatibility generator.
- acceptance:
  - "bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/site-build.spec.ts apps/docs/tests/downloads.spec.ts apps/docs/tests/benchmarks.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts apps/benchmarks/tests/studio.spec.ts --bail proves all four applications render the shared panel/action components and Sass rules while preserving localized routes, existing BEM selectors and link/button semantics. The Docs Benchmarks browser test measures first-metric reachability at 390x900 with fallback fonts and preserves its existing visible-area assertion."
- shipped-in: `1f6e8ff72aad`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 1f6e8ff72aad, validate exit 0 and tests 20/21 claimed, no recorded run cited; acceptance 1/1: (1) Ran exact six-file suite in G95:20 pass,1 skip,0 fail,272 expect() calls across6 files,11.44s. Candidate1f6e8ff72aad is in G95 and the suite passed public Docs… — S2 gate e2e satisfied;20/21 pass (one existing skip),0 fail. Candidate1f6e8ff72aad verified in G95.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/create/gpt-6-luna/r-a063d1b3-all-G3/shared-ui-primitives on develop (refs/heads/wip/create/gpt-6-luna/r-a063d1b3-all-G3/shared-ui-primitives) (1f6e8ff72aadc1664a6bb6a65a8e943dd8912924), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/design.spec.ts --bail` proves AppPanel and action wrappers preserve existing elements, attributes, IDs/classes and variants, while Sass mixins add no global selectors.
- `bun test apps/preview/tests/browser.spec.ts --bail` proves Preview panel geometry, transparent workbench behavior, keyboard focus and theme colors at 1440x900, 1280x640 and 390x844 in brand, light and dark.
- `bun test apps/preview/tests/preview-ui.unit.spec.ts --bail` proves preference swatches resolve only brand/light/dark tokens from shared Sass and contain no duplicated accent hex values.
- `bun run typecheck` and `bun run validate` pass with shared Preview/AppShell source.
- bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/site-build.spec.ts apps/docs/tests/downloads.spec.ts apps/docs/tests/benchmarks.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts apps/benchmarks/tests/studio.spec.ts --bail proves all four applications render the shared panel/action components and Sass rules while preserving localized routes, existing BEM selectors and link/button semantics. The Docs Benchmarks browser test measures first-metric reachability at 390x900 with fallback fonts and preserves its existing visible-area assertion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":2919000,"agent":"gpt-6-luna","at":"2026-12-14T23:27:49.104Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/r-a063d1b3-all-G3/shared-ui-primitives","wallMs":4778000}
