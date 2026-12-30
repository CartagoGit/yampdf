---
id: x-4d3690df
title: "Show measured downloads next to each language and rank daily stacks by volume"
kind: fix
status: review
type: proposal
track: downloads
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:05:05.700Z
---

# x-4d3690df — Show measured downloads next to each language and rank daily stacks by volume

## goal

Display verified daily amounts and coverage or a distinct lifetime count on each package card, sharing a filtered measurement model with the chart and its legend.

## why

The public snapshot includes multiple daily and cumulative providers, but the only expanded section omits all counts. Colour indices currently determine vertical order even when another package dominates.

## non-goals

- No extrapolation, double counting, new statistics endpoints or public package uploads.

## slices

- global_gate: none

### S1 — Surface scoped package counts and use a shared series order
- **Status**: review
- **Files**: `apps/downloads/src/components/downloads-chart.component.tsx`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Use each provider's own reported values. Prefer filtered package days, then scoped cumulative evidence. Show missing evidence explicitly and keep language colours stable.
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts apps/downloads/tests/` to verify zero, missing, cumulative and daily metrics, stable icons and order, and responsive rendering."
  - "Run `bun run typecheck` and `bun run validate` before delivery."
- shipped-in: `5d9fc1fe58b1`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts apps/downloads/tests/` to verify zero, missing, cumulative and daily metrics, stable icons and order, and responsive rendering.
- Run `bun run typecheck` and `bun run validate` before delivery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":455475,"agent":"gpt-6.3-astra","at":"2026-12-30T19:05:09.504Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-4d3690df-all/language-counts","wallMs":455475}
