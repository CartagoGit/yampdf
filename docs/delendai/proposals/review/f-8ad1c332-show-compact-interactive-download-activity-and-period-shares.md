---
id: f-8ad1c332
title: "Show compact interactive download activity and period shares"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:34:33.612Z
---

# f-8ad1c332 — Show compact interactive download activity and period shares

## goal

Show daily stacked downloads and exact period shares together with accessible interaction on small and large screens.

## why

The downloads charts should be visible immediately and distinguish measured version and package breakdowns.

## non-goals

- Registry collection
- Changing publication state

## slices

- global_gate: none

### S1 — Present measured daily counts and period shares with localized responsive charts
- **Status**: review
- **Files**: `apps/downloads/src/components/downloads-chart.component.tsx`, `new:apps/downloads/src/components/downloads-share.component.tsx`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/downloads/tests/downloads-chart.spec.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/downloads/tests/downloads-chart.spec.ts apps/docs/tests/downloads.spec.ts` with real Chromium and inspect mobile and desktop screenshots."
- shipped-in: `3ffa7930a48e`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Run `bun test apps/downloads/tests/downloads-chart.spec.ts apps/docs/tests/downloads.spec.ts` with real Chromium and inspect mobile and desktop screenshots.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1034255,"agent":"gpt-6.2-astra","at":"2026-12-30T23:34:39.849Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/f-8ad1c332-all/downloads-charts","wallMs":1034255}
