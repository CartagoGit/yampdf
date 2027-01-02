---
id: f-efe221d3
title: "Teach Preview data and code with a localized invoice guide"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:24:01.880Z
shipped-in:
  - "0d1bdc41b6d54df766cad849fd8910f33d27c260"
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
- **Status**: done
- **Files**: `new:apps/docs/src/components/preview-guide.component.tsx`, `apps/docs/src/server/build.script.ts`, `libs/app-shell/navigation.service.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `new:apps/docs/tests/preview-guide.spec.ts`, `apps/docs/src/styles/base.scss`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/preview-guide.spec.ts` to verify localized links, mobile presentation and copyable invoice data in Chromium."
- shipped-in: `f4af2adc37b7`
- review-state: done
- review-implementer: gpt-6.2-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0d1bdc41b6d5, validate exit 0 and tests 65/65 claimed, no recorded run cited; acceptance 1/1: (1) The localized invoice guide Chromium test passed for mobile links and copyable invoice and generated source data. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer11-docs.log plus verified local gates on 00edb2522

## acceptance

- Run `bun test apps/docs/tests/preview-guide.spec.ts` to verify localized links, mobile presentation and copyable invoice data in Chromium.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":404162,"agent":"gpt-6.2-astra","at":"2026-12-30T23:24:06.162Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/f-efe221d3-all/preview-data-code-guide","wallMs":3449162}
