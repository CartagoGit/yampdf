---
id: x-aab4fb9d
title: "Serve the CLI workspace directly on localized Preview routes"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T13:15:53.557Z
---

# x-aab4fb9d — Serve the CLI workspace directly on localized Preview routes

## goal

Use the CLI viewport, header and footer across the workspace with compact navigation.

## why

The nested Pages frame clips the workspace and hides CLI chrome.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Share the full viewport and workspace chrome
- **Status**: review
- **DependsOn**: [x-5865eb97]
- **Files**: `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/app-header.component.tsx`, `new:libs/app-shell/workspace-navigation.ui.ts`, `new:libs/app-shell/_workspace-navigation.scss`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/src/styles/_navigation.scss`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/preview/src/client/styles/components/_app-shell.scss`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/footer.ui.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/preview/src/features/templates/template-feature.service.ts`
- **Gate**: type
- **Decisions**: Remove the host iframe and share the responsive navigation.
- acceptance:
  - "Run `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/reader.spec.ts` and check direct routes and local PDF handling."
- shipped-in: `6319450e2379`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/reader.spec.ts` and check direct routes and local PDF handling.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":392193,"agent":"gpt-6.3-astra","at":"2026-12-30T13:16:01.807Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-aab4fb9d-all/preview-shell","wallMs":1177193}
