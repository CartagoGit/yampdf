---
id: x-1885165a
title: "Unify the public Preview workspace and compact site navigation"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T10:25:26.786Z
---

# x-1885165a — Unify the public Preview workspace and compact site navigation

## goal

Expose the browser editor directly, group app and owner links in a compact footer, improve motion and preserve source indentation.

## why

The editor is buried below samples and the footer separates related actions with distracting colors.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Refine shared navigation and browser workspace
- **Status**: review
- **DependsOn**: [x-d7a659ae]
- **Files**: `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/src/styles/_navigation.scss`, `apps/docs/src/styles/_dashboard.scss`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/app-versions.spec.ts`, `libs/app-shell/_theme.scss`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/components/browser-preview-copy.constant.ts`, `apps/preview/src/browser/browser-preview.model.ts`, `apps/preview/src/browser/browser-preview.ui.ts`, `apps/preview/src/browser/_browser-preview.scss`, `apps/docs/tests/playground.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/src/components/home-page.component.tsx`
- **Gate**: type
- **Decisions**: Keep native SDK evidence separate from browser output and respect reduced motion.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop and phone navigation in all apps."
- shipped-in: `02352a3ee889`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":799694,"agent":"gpt-6.3-astra","at":"2026-12-30T10:25:34.311Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1885165a-all/preview-workspace","wallMs":799694}
