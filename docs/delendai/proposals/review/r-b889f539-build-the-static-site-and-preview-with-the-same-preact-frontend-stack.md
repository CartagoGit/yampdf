---
id: r-b889f539
title: "Build the static site and Preview with the same Preact frontend stack"
kind: refactor
status: review
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T13:51:59.321Z
---

# r-b889f539 — Build the static site and Preview with the same Preact frontend stack

## goal

Use Preact TSX, Sass and Bun throughout the two frontend applications and keep the documentation deployable on static GitHub Pages.

## why

The initial documentation slice uses Astro for two static pages while Preview already uses Preact TSX. The owner wants a consistent frontend stack and source of truth. Moving the small documentation site avoids a rewrite of Preview and removes the duplicated component model and the Astro toolchain. The existing bilingual copy, generated distribution data and repository evidence remain useful.

## non-goals

- Do not replace or rewrite Preview, publish the site, change package distribution status, or add another frontend framework.
- Do not drop the separate apps, Pages base path, generated release matrix, or existing documentation use cases.

## slices

- global_gate: none

### S1 — Render the documentation with shared Preact and Sass pins
- **Status**: review
- **Files**: `package.json`, `bun.lock`, `.gitignore`, `apps/docs/package.json`, `apps/preview/package.json`, `del:apps/docs/astro.config.mjs`, `del:apps/docs/src/layouts/site.layout.astro`, `del:apps/docs/src/pages/index.astro`, `del:apps/docs/src/pages/distribution.astro`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/styles/base.scss`, `new:apps/docs/src/components/site-layout.component.tsx`, `new:apps/docs/src/components/home-page.component.tsx`, `new:apps/docs/src/components/distribution-page.component.tsx`, `new:apps/docs/src/client/site-controls.ui.ts`, `new:apps/docs/src/server/build.script.ts`, `new:apps/docs/tests/site-build.spec.ts`
- **Gate**: e2e
- **Decisions**: Use Preact components and preact-render-to-string at build time. Bun emits HTML per route and locale with Sass assets and a small shared-language control script where needed. Keep the existing docs:build and docs dev entry points, generate the matrix from its existing service, normalize DOCS_BASE, preserve keyboard controls, all three accessible themes and reduced-motion behavior, and use one workspace catalog for Preact and Sass versions. English and Spanish are static navigable versions. Subsequent documentation playground and Preview link work uses Preact TSX; preserve framework-independent experiment code from f-9cedc316 S2.
- acceptance:
  - "`bun install --frozen-lockfile` installs the shared frontend pins and the resulting workspace lockfile has no Astro entries."
  - "`bun run docs:build` with DOCS_BASE set to /yampdf emits home and distribution pages in English and Spanish, with working local assets, navigation and matrix data and without requiring a static host to run Node or Bun."
  - "`bun test apps/docs/tests --bail` proves the exact support matrix, base-path links, translated pages and static output. `bun run typecheck` and `bun run validate` pass."
- ledger: {"activeMs":241507,"agent":"gpt-5.6-luna","at":"2026-12-12T14:05:13.507Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/r-b889f539-S1/build-the-static-site-and-preview-with-the-same","wallMs":241507}
- shipped-in: `9a2d3e1d64d2`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `bun install --frozen-lockfile` installs the shared frontend pins and the resulting workspace lockfile has no Astro entries.
- `bun run docs:build` with DOCS_BASE set to /yampdf emits home and distribution pages in English and Spanish, with working local assets, navigation and matrix data and without requiring a static host to run Node or Bun.
- `bun test apps/docs/tests --bail` proves the exact support matrix, base-path links, translated pages and static output. `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T13:52:10.357Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/r-b889f539-all/work"}
