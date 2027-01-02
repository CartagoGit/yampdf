---
id: x-742908d8
title: "Use one content origin for Benchmarks, Downloads, installation and SDK pages"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:22:42.539Z
---

# x-742908d8 — Use one content origin for Benchmarks, Downloads, installation and SDK pages

## goal

Use shared heading, gutter and panel alignment across the published applications and standalone comparisons.

## why

At 1440 pixels the benchmarks heading begins at 112 by 188 while downloads starts at 46 by 138. The custom maximum width and stacked heading padding move the comparison controls on every navigation.

## non-goals

- Keep the full height editor and reader usable. Do not change benchmark outcomes.

## slices

- global_gate: none

### S1 — Align responsive headings and remove the private benchmark width limit
- **Status**: review
- **DependsOn**: [f-cc5c4878, x-c904e1ab, x-f6ca3111]
- **Files**: `libs/app-shell/_primitives.scss`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/preview/src/browser/_browser-preview.scss`, `new:apps/docs/tests/content-layout.spec.ts`, `apps/docs/src/styles/_navigation.scss`
- **Gate**: type
- **Decisions**: Keep the artwork and sticky shell. Compare geometric bounds and document overflow in Chromium from real localized static builds.
- acceptance:
  - "Run `bun test apps/docs/tests/content-layout.spec.ts apps/docs/tests/benchmarks.spec.ts` with desktop and mobile layouts."
  - "Run `bun run validate` and verify the site titles and content align across routes."
- shipped-in: `b499e7aeeab2`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/content-layout.spec.ts apps/docs/tests/benchmarks.spec.ts` with desktop and mobile layouts.
- Run `bun run validate` and verify the site titles and content align across routes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":363561,"agent":"gpt-6.3-astra","at":"2026-12-30T22:22:52.996Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-742908d8-all/align-apps","wallMs":1027561}
