---
id: x-9122978c
title: "Align benchmark rows and order workloads by numeric scale"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T08:04:57.056Z
---

# x-9122978c — Align benchmark rows and order workloads by numeric scale

## goal

Read paired results by library and sort 2, 10 and 100 documents consistently across views.

## why

The desktop grid repeats package names for each metric and the workload list sorts digits alphabetically.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Align paired measurements in the desktop results table
- **Status**: review
- **DependsOn**: [f-95e9b05d]
- **Files**: `apps/benchmarks/src/components/coverage.component.tsx`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/styles/studio.scss`
- **Gate**: type
- **Decisions**: Share numeric sorting between views and retain accessible names and mobile cards.
- acceptance:
  - "Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` and verify desktop and phone coverage against verified evidence."
- shipped-in: `811e725aa417`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` and verify desktop and phone coverage against verified evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":160792,"agent":"gpt-6.3-astra","at":"2026-12-30T08:05:03.687Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9122978c-all/align-benchmark-rows","wallMs":160792}
