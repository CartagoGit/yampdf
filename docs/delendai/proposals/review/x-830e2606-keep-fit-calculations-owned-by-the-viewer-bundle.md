---
id: x-830e2606
title: "Keep fit calculations owned by the viewer bundle"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T13:39:11.417Z
---

# x-830e2606 — Keep fit calculations owned by the viewer bundle

## goal

Avoid moving the PDF loader into an extra shared browser adapter chunk.

## why

The canonical client manifest test failed after adding zoom.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Restore the viewer dependency boundary
- **Status**: review
- **DependsOn**: [x-5865eb97]
- **Files**: `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`
- **Gate**: type
- **Decisions**: Delegate browser fit calculations to the existing viewer.
- acceptance:
  - "Run `bun test apps/preview/tests/preview.spec.ts -t "serves bundled modules"` and verify the browser toolbar."
- shipped-in: `077b7aa2846a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/preview.spec.ts -t "serves bundled modules"` and verify the browser toolbar.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":710934,"agent":"gpt-6.3-astra","at":"2026-12-30T13:39:30.066Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-830e2606-all/preview-fit","wallMs":710934}
