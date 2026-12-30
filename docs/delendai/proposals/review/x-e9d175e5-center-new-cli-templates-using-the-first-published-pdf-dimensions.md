---
id: x-e9d175e5
title: "Center new CLI templates using the first published PDF dimensions"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:12:50.219Z
---

# x-e9d175e5 — Center new CLI templates using the first published PDF dimensions

## goal

Use the same fitted first frame for native Preview as the released gallery while keeping zoom changes for subsequent edits.

## why

A 390px CLI window displays a 1123px landscape certificate in a 348px viewer. The native template path carries a default or previous scale across selections.

## non-goals

- Do not disturb manual zoom when editing the same document. Do not change any published release or PDF bytes.

## slices

- global_gate: none

### S1 — Fit initial and newly selected CLI documents exactly once before first paint
- **Status**: review
- **DependsOn**: [x-1e9f005d, x-f2cbd7c6, x-9c3e1d44]
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: type
- **Decisions**: Share viewer placement. Confirm explicit zoom is preserved while editing the same document.
- acceptance:
  - "Run `bun test apps/preview/tests/preview.spec.ts -t "header template selection"` and exercise portrait and landscape selections at desktop and phone widths."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `5d4989324e9c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/preview.spec.ts -t "header template selection"` and exercise portrait and landscape selections at desktop and phone widths.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":490466,"agent":"gpt-6.3-astra","at":"2026-12-30T21:12:59.090Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-e9d175e5-all/native-fit","wallMs":490466}
