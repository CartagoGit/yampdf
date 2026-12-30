---
id: f-ee96d4eb
title: "Report paired optimization opportunities from verified benchmark evidence"
kind: feat
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T04:36:33.338Z
---

# f-ee96d4eb — Report paired optimization opportunities from verified benchmark evidence

## goal

Expose the current per-metric gaps seen in the Studio across every comparable package and workload as machine-readable JSON.

## why

The invoice case shows why latency alone is insufficient. A fast render can still cost more memory or generate larger output.

## non-goals

- Do not change evidence admission, compare unrelated machines, or infer causality or statistical significance.

## slices

- global_gate: none

### S1 — Share paired medians and expose a verified gap report
- **Status**: review
- **Files**: `apps/benchmarks/src/data/measurement.service.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/server/studio.script.ts`, `docs/planning/09-benchmarks.md`
- **Gate**: type
- **Decisions**: Keep pair matching, units, and gap calculation common to the Studio and repository benchmark CLI.
- acceptance:
  - "Run `bun test apps/benchmarks/src/components` to verify stale and incompatible exclusions, missing metrics, zero denominators, and run against the hosted evidence fixture."
- shipped-in: `9699c79a4d76`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/benchmarks/src/components` to verify stale and incompatible exclusions, missing metrics, zero denominators, and run against the hosted evidence fixture.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":100550,"agent":"gpt-6.3-astra","at":"2026-12-30T04:36:39.452Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-ee96d4eb-all-G3/benchmark-gap-report","wallMs":100550}
