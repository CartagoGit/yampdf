---
id: x-64b540e9
title: "Fit paired benchmark measurements on screen and simplify comparison surfaces"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:21:51.353Z
---

# x-64b540e9 — Fit paired benchmark measurements on screen and simplify comparison surfaces

## goal

Align paired samples vertically under one column per metric, with readable mobile labels and no nested frames.

## why

Eleven nowrap columns force sideways scrolling even on desktop and separate matching observations.

## non-goals

- No changes to benchmark evidence or ranking.

## slices

- global_gate: none

### S1 — Align metrics and participants across screen widths
- **Status**: review
- **Files**: `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Keep one semantic row per pair and a labeled mobile layout with the same measurements.
- acceptance:
  - "Run `bun run validate` and the Chromium benchmarks test for viewport fit and paired values."
- shipped-in: `fe5a69bdb444`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and the Chromium benchmarks test for viewport fit and paired values.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":713536,"agent":"gpt-6.3-astra","at":"2026-12-29T23:21:59.178Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-64b540e9-all/benchmark-tables","wallMs":713536}
