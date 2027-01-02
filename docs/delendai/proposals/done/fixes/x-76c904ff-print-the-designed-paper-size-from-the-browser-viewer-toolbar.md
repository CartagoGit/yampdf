---
id: x-76c904ff
title: "Print the designed paper size from the browser viewer toolbar"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T23:17:38.975Z
shipped-in:
  - "f2f98f2e3d563bbd94d95eb9c535c35038f2c14a"
---

# x-76c904ff — Print the designed paper size from the browser viewer toolbar

## goal

Place icon-only open and print actions together and preserve the designed paper size in printed browser drafts.

## why

The draft canvas sets its screen size but the print document can fall back to default printer paper, especially when the inspector selects a custom format.

## non-goals

- Do not change native CLI rendering or send documents to another service.

## slices

- global_gate: none

### S1 — Use page size from the editor for printing and test actual output dimensions
- **Status**: done
- **DependsOn**: [x-e8eb69f8, x-971e4393]
- **Files**: `apps/preview/src/browser/browser-preview.model.ts`, `apps/preview/src/browser/browser-preview.ui.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/tests/browser-preview.spec.ts`, `apps/docs/tests/content-layout.spec.ts`, `new:apps/docs/tests/studio-print.spec.ts`
- **Gate**: type
- **Decisions**: Preserve CSS page margins. Respect explicitly selected dimensions and verify a PDF produced by Chromium, with accessible labels for icon-only buttons.
- acceptance:
  - "Run `bun test apps/preview/tests/browser-preview.spec.ts apps/docs/tests/studio-print.spec.ts apps/docs/tests/content-layout.spec.ts` including paper sizes and toolbar geometry."
  - "Run `bun run validate` successfully."
- shipped-in: `23494b234093`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f2f98f2e3d56, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) bun test passed 6 browser tests, covering 5 Chromium paper sizes and toolbar geometry. (2) bun run validate passed; typecheck and CI workflow audit also passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ui-peer/logs/x-76c904ff.log and validated db923be67

## acceptance

- Run `bun test apps/preview/tests/browser-preview.spec.ts apps/docs/tests/studio-print.spec.ts apps/docs/tests/content-layout.spec.ts` including paper sizes and toolbar geometry.
- Run `bun run validate` successfully.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":415000,"agent":"gpt-6.3-astra","at":"2026-12-30T23:17:53.174Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-76c904ff-all/studio-print","wallMs":415000}
