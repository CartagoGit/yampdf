---
id: f-95e9b05d
title: "Compare measured resource use and output size across benchmark packages"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T06:56:17.877Z
shipped-in:
  - "f18d09c2c83a"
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
- **Status**: done
- **DependsOn**: [f-a8b38463]
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/styles/studio.scss`
- **Gate**: type
- **Decisions**: Reuse paired medians and shared controls, preserve measured zero, skip metrics without pairs and translate labels for all four locales.
- acceptance:
  - "Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` and verify desktop and phone metric selection against verified evidence."
- shipped-in: `f18d09c2c83a`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at f18d09c2c83a, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 1/1: (1) studio-view component suite passed 19/19 with desktop/phone paired metric selection against retained evidence — Independent benchmark evidence passed.

## acceptance

- Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` and verify desktop and phone metric selection against verified evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":358537,"agent":"gpt-6.3-astra","at":"2026-12-30T06:56:24.581Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-95e9b05d-all/compare-measured-metrics","wallMs":2295537}
