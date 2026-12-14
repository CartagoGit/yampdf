---
id: r-661b37a3
title: "Use the Preview design system across the public YamPdf applications"
kind: refactor
status: review
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:40:32.692Z
---

# r-661b37a3 — Use the Preview design system across the public YamPdf applications

## goal

Make Preview, the public dashboard, Documentation, Downloads and Benchmarks consume one shared set of theme primitives, brand assets, identity markup and application chrome.

## why

The current site uses a separate palette and header style despite storing the same theme identifiers as Preview. The two shells should render the same brand, light and dark tokens, use the same dimensions, motion and focus patterns where controls are shared, and keep app-specific functions accessible.

## non-goals

- No changes to PDF generation, download data, benchmark evidence or registry publication.
- No copy of the Preview palette or brand artwork inside the public applications.

## slices

- global_gate: none

### S1 — Share theme primitives, brand identity, header and footer chrome
- **Status**: pending
- **Files**: `new:libs/app-shell/_theme.scss`, `new:libs/app-shell/_chrome.scss`, `new:libs/app-shell/_select.scss`, `new:libs/app-shell/app-select.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/benchmarks/src/components/studio-view.component.tsx`, `new:libs/app-shell/dropdown.ui.ts`, `new:libs/app-shell/preferences.component.tsx`, `libs/app-shell/preferences.service.ts`, `apps/preview/src/client/dropdown.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/styles/components/_controls.scss`, `apps/preview/src/client/styles/components/_responsive.scss`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/tests/shell-handoff.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/dropdown.spec.ts`, `libs/app-shell/app-header.component.tsx`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/styles/_foundation.scss`, `apps/preview/src/client/styles/components/_app-shell.scss`, `apps/preview/src/client/styles/components/_footer.scss`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/benchmarks/src/styles/studio.scss`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/preview/tests/view-source.helper.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`
- **Gate**: e2e
- **Decisions**: Extract the existing Preview palette and mode selectors into the shared shell. Reuse shared semantic tokens, the existing owner artwork, and common header/footer components across entry points while preserving localized routes and Preview behavior.
- acceptance:
  - "`bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves all themes and localized navigation on desktop and mobile, consistent brand chrome and correct Pages asset paths."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `e721851ef5eb`

## acceptance

- `bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves all themes and localized navigation on desktop and mobile, consistent brand chrome and correct Pages asset paths.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":216000,"agent":"gpt-6-luna","at":"2026-12-14T22:40:43.020Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/r-661b37a3-all-G2/shared-app-shell-branding","wallMs":1341000}
