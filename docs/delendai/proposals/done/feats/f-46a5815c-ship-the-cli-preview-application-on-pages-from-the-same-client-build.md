---
id: f-46a5815c
title: "Ship the CLI Preview application on Pages from the same client build"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:59:40.307Z
shipped-in:
  - "0885b41fc8cf82be14f7c9efa25c474e2967536a"
---

# f-46a5815c — Ship the CLI Preview application on Pages from the same client build

## goal

Use the Preview client entry, studio controller, components, styles and local viewer on Pages.

## why

The dedicated route still renders a parallel interface.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Share the compiled CLI Preview with Pages
- **Status**: done
- **DependsOn**: [f-0b044d36]
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/server/client-build.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/browser/browser-preview.ui.ts`, `new:apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/styles/style.scss`, `new:apps/preview/src/client/styles/components/_static-studio.scss`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/reader.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/browser/_browser-preview.scss`, `apps/preview/src/browser/browser-preview.model.ts`, `apps/preview/tests/browser-preview.spec.ts`
- **Gate**: type
- **Decisions**: Adapt unavailable server operations to the isolated local browser renderer.
- acceptance:
  - "Run `bun test apps/docs/tests/reader.spec.ts` and verify the actual Preview client, browser editing, local PDF and zero server API calls."
- shipped-in: `feffccfc69c4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0885b41fc8cf, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 1/1: (1) Reader suite passed actual CLI Preview, browser editing, local PDF, and no server API requests. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer13-docs.log plus verified local gates on 9b888aeb9

## acceptance

- Run `bun test apps/docs/tests/reader.spec.ts` and verify the actual Preview client, browser editing, local PDF and zero server API calls.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":589095,"agent":"gpt-6.3-astra","at":"2026-12-30T11:59:47.532Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-46a5815c-all/compiled-preview","wallMs":589095}
