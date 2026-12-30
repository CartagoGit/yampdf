---
id: x-543121c5
title: "Quantify matched resource gaps in Benchmark Studio"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:23:34.169Z
---

# x-543121c5 — Quantify matched resource gaps in Benchmark Studio

## goal

Show measured excess time, CPU, peak memory and output size from matched samples in the selected comparison.

## why

Showing metric names alone hides the size of the gap. Taking medians independently can compare different samples when optional values are absent.

## non-goals

- No performance claims across different fixtures, historical records or unrelated packages.

## slices

- global_gate: none

### S1 — Use matching observations and translate measured deltas
- **Status**: review
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`
- **Gate**: type
- **Decisions**: Share the metric definitions and use one intersection of finite pair values per metric. Show localized absolute differences only for current comparable evidence.
- acceptance:
  - "Run `bun test apps/benchmarks/src` with asymmetric samples, missing values, multiple peers, and all four locales."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `57bfc349d390`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/benchmarks/src` with asymmetric samples, missing values, multiple peers, and all four locales.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":108481,"agent":"gpt-6.3-astra","at":"2026-12-30T00:23:42.120Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-543121c5-all/paired-resource-deltas","wallMs":1948481}
