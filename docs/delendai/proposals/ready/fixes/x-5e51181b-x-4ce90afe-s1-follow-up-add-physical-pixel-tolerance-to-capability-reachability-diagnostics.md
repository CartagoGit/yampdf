---
id: x-5e51181b
title: "x-4ce90afe S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics"
kind: fix
status: ready
type: proposal
track: preview
date: 2026-12-15
follows: x-4ce90afe S1
---

# x-5e51181b — x-4ce90afe S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics

## goal

Meet the criteria mai-code-2-flash found unmet in x-4ce90afe S1:

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts: apps/preview/tests/capabilities.spec.ts records the 36.07 fixture as DPR-1 and sends CDP mouse events, but the synthetic click listener asserts only dataset.clicked and activeElement, never event.isTrusted or the measured 36.07px/844.07px physical boundary; the 36.5 fixture is separate and focused/clicked, but neither its rect height nor the separate fractional physical-pixel boundary is asserted explicitly

## why

The review of x-4ce90afe S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-4ce90afe: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Add physical-pixel tolerance to capability reachability diagnostics
- **Status**: pending
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts"

## acceptance

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts
