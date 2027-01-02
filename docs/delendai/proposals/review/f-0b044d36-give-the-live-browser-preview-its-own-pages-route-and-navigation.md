---
id: f-0b044d36
title: "Give the live browser Preview its own Pages route and navigation"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:36:16.472Z
---

# f-0b044d36 — Give the live browser Preview its own Pages route and navigation

## goal

Make Preview directly reachable from every page and the landing page without loading SDK records.

## why

The editor is hidden inside a query mode of SDK examples.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Expose a dedicated localized browser studio
- **Status**: review
- **DependsOn**: [f-9ec4effc]
- **Files**: `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `libs/app-shell/navigation.service.ts`, `libs/app-shell/app-header.component.tsx`, `libs/app-shell/tests/navigation.spec.ts`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the editor, file reader and application version. Preserve existing links.
- acceptance:
  - "Run `bun test apps/docs/tests` and verify the editor on its own route with no SDK payload."
- shipped-in: `f4b45781b5d6`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests` and verify the editor on its own route with no SDK payload.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":286084,"agent":"gpt-6.3-astra","at":"2026-12-30T11:36:24.916Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-0b044d36-all/preview-route","wallMs":286084}
