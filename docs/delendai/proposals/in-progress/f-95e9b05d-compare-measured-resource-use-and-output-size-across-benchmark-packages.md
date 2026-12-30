---
id: f-95e9b05d
title: "Compare measured resource use and output size across benchmark packages"
kind: feat
status: in-progress
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T06:56:17.877Z
---

# f-95e9b05d — Compare measured resource use and output size across benchmark packages

## goal

Switch the matched multi-package chart between time, CPU, memory, scratch space and PDF bytes.

## why

The chart only shows elapsed time while measured size and memory gaps are buried in the detail text.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Render paired metric selection in the shared benchmark chart
- **Status**: pending
- **DependsOn**: [f-a8b38463]
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/styles/studio.scss`
- **Gate**: type
- **Decisions**: Reuse paired medians and shared controls, preserve measured zero, skip metrics without pairs and translate labels for all four locales.
- acceptance:
  - "Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` and verify desktop and phone metric selection against verified evidence."

## acceptance

- Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` and verify desktop and phone metric selection against verified evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T06:56:24.581Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/f-95e9b05d-all/compare-measured-metrics"}
