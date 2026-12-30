---
id: x-e9d175e5
title: "Center new CLI templates using the first published PDF dimensions"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:12:50.219Z
shipped-in:
  - "5d36e83b8"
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
- **Status**: done
- **DependsOn**: [x-1e9f005d, x-f2cbd7c6, x-9c3e1d44]
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: type
- **Decisions**: Share viewer placement. Confirm explicit zoom is preserved while editing the same document.
- acceptance:
  - "Run `bun test apps/preview/tests/preview.spec.ts -t "header template selection"` and exercise portrait and landscape selections at desktop and phone widths."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `5d4989324e9c`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5d36e83b8, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) native-fit-regression.log records the header template selection test passing with the actual preview browser; cli-frame-matrix.log records widths 320, 390, 102… (2) GitHub pr.yml run 52845227737 succeeded on exact integrated SHA 5d36e83b8. — Independent review approved: initial native Preview placement is computed using first-page dimensions and the visible viewer viewport, while subsequent edits retain user zoom. Desktop and phone template-selection/anchor checks pass in the recorded browser receipts.

## acceptance

- Run `bun test apps/preview/tests/preview.spec.ts -t "header template selection"` and exercise portrait and landscape selections at desktop and phone widths.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":490466,"agent":"gpt-6.3-astra","at":"2026-12-30T21:12:59.090Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-e9d175e5-all/native-fit","wallMs":490466}
