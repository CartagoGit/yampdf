---
id: x-84e1f395
title: "Match browser print paper overrides and cascaded CSS page dimensions"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:31:34.143Z
---

# x-84e1f395 — Match browser print paper overrides and cascaded CSS page dimensions

## goal

Keep the browser canvas and printed output aligned for cascading page declarations and explicit paper overrides.

## why

A first-page or important size can defeat the explicit paper setting, while repeated page declarations produce a stale canvas size.

## non-goals

- Changing native PDF sizing
- Changing the static Studio orchestration API

## slices

- global_gate: none

### S1 — Resolve authored page rules with CSSOM and preserve non-size descriptors
- **Status**: review
- **Files**: `apps/preview/src/browser/browser-preview.ui.ts`, `apps/preview/src/browser/browser-preview.model.ts`, `apps/docs/tests/studio-print.spec.ts`, `apps/preview/tests/browser-preview.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/studio-print.spec.ts apps/preview/tests/browser-preview.spec.ts` and inspect actual Chromium PDF page boxes and screen paper."
- shipped-in: `bb159a72b3be`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Run `bun test apps/docs/tests/studio-print.spec.ts apps/preview/tests/browser-preview.spec.ts` and inspect actual Chromium PDF page boxes and screen paper.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":740014,"agent":"gpt-6.2-astra","at":"2026-12-30T23:31:40.579Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-84e1f395-all/print-css-cascade","wallMs":2868014}
