---
id: f-efe221d3
title: "Teach Preview data and code with a localized invoice guide"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:24:01.880Z
---

# f-efe221d3 — Teach Preview data and code with a localized invoice guide

## goal

Link Preview workspaces to a localized Pages guide with a reproducible invoice example.

## why

The Data and Code workspaces need contextual instructions for editing real template data and using generated source.

## non-goals

- Changing PDF rendering or release versions

## slices

- global_gate: none

### S1 — Publish and connect the guide using the shared Docs and Preview components
- **Status**: review
- **Files**: `new:apps/docs/src/components/preview-guide.component.tsx`, `apps/docs/src/server/build.script.ts`, `libs/app-shell/navigation.service.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `new:apps/docs/tests/preview-guide.spec.ts`, `apps/docs/src/styles/base.scss`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/preview-guide.spec.ts` to verify localized links, mobile presentation and copyable invoice data in Chromium."
- shipped-in: `f4af2adc37b7`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Run `bun test apps/docs/tests/preview-guide.spec.ts` to verify localized links, mobile presentation and copyable invoice data in Chromium.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":404162,"agent":"gpt-6.2-astra","at":"2026-12-30T23:24:06.162Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/f-efe221d3-all/preview-data-code-guide","wallMs":3449162}
