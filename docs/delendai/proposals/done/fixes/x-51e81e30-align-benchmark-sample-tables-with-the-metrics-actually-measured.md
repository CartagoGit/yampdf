---
id: x-51e81e30
title: "Align benchmark sample tables with the metrics actually measured"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T01:53:30.445Z
shipped-in:
  - "1c91d95089b4"
---

# x-51e81e30 — Align benchmark sample tables with the metrics actually measured

## goal

Keep participant measurements legible and aligned on desktop and compact screens.

## why

Live benchmark 52653532264 includes columns with no observations. The same metrics are inconsistently hidden in summary cards, tables and comparisons.

## non-goals

- Do not manufacture missing samples or change methodology.

## slices

- global_gate: none

### S1 — Project available measures from both participants and align values reliably
- **Status**: done
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Distinguish zero and absent measurements. Keep missing metric names in a compact note. Check real browser layout, narrow and desktop, using hosted benchmark artifacts.
- acceptance:
  - "Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` with missing and zero-valued samples."
  - "Run `bun test apps/docs/tests/benchmarks.spec.ts` against hosted evidence at phone, laptop and desktop widths and verify value alignment."
- shipped-in: `1c91d95089b4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at 1c91d95089b4, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 2/2: (1) Independently executed studio-view.component.spec.ts, including missing/zero/partial samples and matched-pair cases: passes as part of 30/30 tests, 335 asserti… (2) Pinned-browser Docs test passed against verified hosted release-0.73.0/paired-final artifact, 320px and phone/laptop/desktop routes; verifies per-library align… — Inspected delivered projection and sample-table diff. Source files exactly match review unit. Independent bun run typecheck and bun run validate both exit 0. Logs /tmp/bench-jan01-tests.log /tmp/bench-jan01-typecheck.log /tmp/bench-jan01-validate.log.

## acceptance

- Run `bun test apps/benchmarks/src/components/studio-view.component.spec.ts` with missing and zero-valued samples.
- Run `bun test apps/docs/tests/benchmarks.spec.ts` against hosted evidence at phone, laptop and desktop widths and verify value alignment.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":125240,"agent":"gpt-6.3-astra","at":"2026-12-30T01:53:36.719Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-51e81e30-all-G2/benchmark-readable-samples","wallMs":125240}
