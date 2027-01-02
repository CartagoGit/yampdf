---
id: f-8ad1c332
title: "Show compact interactive download activity and period shares"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:34:33.612Z
shipped-in:
  - "3ffa7930a48e1ef9c7cc19a9d06ed6d8f3ab5fd6"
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
- **Status**: done
- **Files**: `apps/downloads/src/components/downloads-chart.component.tsx`, `new:apps/downloads/src/components/downloads-share.component.tsx`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/downloads/tests/downloads-chart.spec.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/downloads/tests/downloads-chart.spec.ts apps/docs/tests/downloads.spec.ts` with real Chromium and inspect mobile and desktop screenshots."
- shipped-in: `3ffa7930a48e`
- review-state: done
- review-implementer: gpt-6.2-astra
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 3ffa7930a48e, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 1/1: (1) Chromium Downloads route and chart suites passed. Inspected g13-390.png and g13-1440.png with fixture measurements only: vertically stacked mobile charts, pair… — Review of shipped changes and current code at 5c3dc6c17, release-0.77.0/g13-tests.log and g13-starter.log. Validation and typecheck at a7dd9b73b, no source changes since (only review records).

## acceptance

- Run `bun test apps/downloads/tests/downloads-chart.spec.ts apps/docs/tests/downloads.spec.ts` with real Chromium and inspect mobile and desktop screenshots.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1034255,"agent":"gpt-6.2-astra","at":"2026-12-30T23:34:39.849Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/f-8ad1c332-all/downloads-charts","wallMs":1034255}
