---
id: x-64b540e9
title: "Fit paired benchmark measurements on screen and simplify comparison surfaces"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:21:51.353Z
shipped-in:
  - "fe5a69bdb444"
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
- **Status**: done
- **Files**: `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Keep one semantic row per pair and a labeled mobile layout with the same measurements.
- acceptance:
  - "Run `bun run validate` and the Chromium benchmarks test for viewport fit and paired values."
- shipped-in: `fe5a69bdb444`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at fe5a69bdb444, validate exit 0 and tests 22/22 claimed, no recorded run cited; acceptance 1/1: (1) Independently reran bun run validate: PASS exit0. Pinned Chromium benchmarks test plus projection suite passed original hosted ci-benchmarks 11/11 (170 asserti… — Inspected complete original 7431bc7af paired table/surface patch and shipped fe5a69bdb444 tablet refinement, not only final six-line delta. Fixed-width desktop table, labeled paired mobile grid and responsive coverage summaries preserve measurements. Tested source identical to review unit; prior independent typecheck exit0 on unchanged benchmark files. Logs /tmp/bench-jan02-hosted.log /tmp/bench-jan02-larger.log /tmp/bench-jan02-validate.log.

## acceptance

- Run `bun run validate` and the Chromium benchmarks test for viewport fit and paired values.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":713536,"agent":"gpt-6.3-astra","at":"2026-12-29T23:21:59.178Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-64b540e9-all/benchmark-tables","wallMs":713536}
