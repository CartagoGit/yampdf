---
id: x-0c1a1034
title: "Align the public frame with Preview and show five versioned destinations on Home"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:39:02.279Z
---

# x-0c1a1034 — Align the public frame with Preview and show five versioned destinations on Home

## goal

Keep the shared navigation stationary across public routes and make every destination immediately accessible.

## why

The dashboard lacks Preview and public route changes move header and footer.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Align the public frame with Preview and show five versioned destinations on Home
- **Status**: pending
- **DependsOn**: [x-aab4fb9d]
- **Files**: `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/docs/src/styles/_navigation.scss`, `apps/docs/src/styles/_dashboard.scss`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `libs/app-shell/_workspace-navigation.scss`, `libs/app-shell/navigation.service.ts`, `libs/app-shell/_chrome.scss`, `apps/preview/src/client/styles/components/_responsive.scss`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/components/_app-shell.scss`
- **Gate**: type
- **Decisions**: Share viewport geometry and navigation transitions through Sass. Reuse manifest versions for both Preview routes.
- acceptance:
  - "Run `bun test apps/docs/tests/site-build.spec.ts` to verify localized navigation and versions."
  - "Run `bun run docs:build` and check desktop and mobile layout in the browser."

## acceptance

- Run `bun test apps/docs/tests/site-build.spec.ts` to verify localized navigation and versions.
- Run `bun run docs:build` and check desktop and mobile layout in the browser.
