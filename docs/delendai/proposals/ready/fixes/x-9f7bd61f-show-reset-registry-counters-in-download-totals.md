---
id: x-9f7bd61f
title: "Show reset registry counters in download totals"
kind: fix
status: ready
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:09:42.391Z
---

# x-9f7bd61f — Show reset registry counters in download totals

## goal

Retain the provider-reported cumulative value and label its reset in the Downloads summary.

## why

The package activity table reports counter resets while the registry totals summary omits them.

## non-goals

- No source aggregation, derived deltas, or export changes.

## slices

- global_gate: none

### S1 — Show reset totals and keep download language marks readable
- **Status**: pending
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-chart.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` with reset summary, stacked chart filtering and language icon checks."

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` with reset summary, stacked chart filtering and language icon checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-30T17:09:47.958Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9f7bd61f-all/work"}
