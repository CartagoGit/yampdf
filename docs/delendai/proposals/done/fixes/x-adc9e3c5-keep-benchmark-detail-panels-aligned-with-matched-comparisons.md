---
id: x-adc9e3c5
title: "Keep benchmark detail panels aligned with matched comparisons"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:37:31.807Z
shipped-in:
  - "31accf26314951ba2513d0e0836bbb4ef10f6c25"
---

# x-adc9e3c5 — Keep benchmark detail panels aligned with matched comparisons

## goal

Show medians and ranges for the same matched observations as the multi-library chart and make metric comparisons readable on desktop and phones.

## why

A missing measurement on one side currently lets an unmatched outlier distort the detail bars while the comparison correctly excludes that observation.

## non-goals

- Do not change raw evidence or suppress standalone sample values in the table.

## slices

- global_gate: none

### S1 — Share paired metrics and present them as aligned comparison rows
- **Status**: done
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/data/measurement.service.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/coverage.component.tsx`
- **Gate**: type
- **Decisions**: Match by pair identifier per metric, retain zeros, and display the effective pair count. Use nested BEM and existing theme tokens.
- acceptance:
  - "Run `bun test apps/benchmarks` including asymmetric and disjoint samples."
  - "Run `bun run typecheck` and verify layout at narrow and wide viewport sizes."
- shipped-in: `e028f7a0f7e4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 31accf263149, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) Matched benchmark tests pass with asymmetric and disjoint pairs; 28 suite tests passed. (2) bun run typecheck passed and 390px plus 1440px benchmark layouts were verified. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: downloads-peer/logs/shared.log plus verified local gates on e10a5da41

## acceptance

- Run `bun test apps/benchmarks` including asymmetric and disjoint samples.
- Run `bun run typecheck` and verify layout at narrow and wide viewport sizes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":185568,"agent":"gpt-6.3-astra","at":"2026-12-30T02:37:37.545Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-adc9e3c5-all-G2/paired-benchmark-details","wallMs":185568}
