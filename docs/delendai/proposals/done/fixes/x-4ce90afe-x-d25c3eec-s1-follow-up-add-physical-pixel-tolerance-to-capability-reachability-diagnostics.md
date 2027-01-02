---
id: x-4ce90afe
title: "x-d25c3eec S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
follows: x-d25c3eec S1
shipped-in:
  - "ab14f1eadd49"
---

# x-4ce90afe — x-d25c3eec S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics

## goal

Meet the criteria mai-code-2-flash found unmet in x-d25c3eec S1:

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts: apps/preview/tests/capabilities.spec.ts does not assert DPR 1, explicitly prove the measured 0.07 CSS-pixel synthetic overflow, or cover and assert a separate fractional physical-pixel boundary: the fixture is 36.07px and physicalPixelTolerance=1/Math.max(1,devicePixelRatio), while there is no DPR override/assertion and the synthetic tolerance fixture uses element.click(), not focused/trusted physical-pointer dispatch
- apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes — proven by apps/preview/tests/capabilities.spec.ts: apps/preview/tests/capabilities.spec.ts loops every shipped theme including forest and focus/scroll/measures the real templateOpenMergeDialog at 390x844, but it invokes mergeAction.click() and never sends a trusted physical-pointer click after focus/scroll; the same DOM-only dispatch defect also applies to the later brand-theme merge launch, so real pointer dispatch and merge opening are not independently proven

## why

The review of x-d25c3eec S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-d25c3eec: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Add physical-pixel tolerance to capability reachability diagnostics
- **Status**: done
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts"
  - "apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2604a53
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2604a53
- ledger: {"activeMs":65812,"agent":"gpt-5.6-luna","at":"2026-12-15T21:48:40.812Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-4ce90afe-S1/x-d25c3eec-s1-follow-up-add-physical-pixel","wallMs":65812}
- shipped-in: `ab14f1eadd49`
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2604a53
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2604a53
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-5e51181b
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2604a53
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2604a53
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2604a53
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2604a53
- review-log: requested_changes by mai-code-2-flash — Unmet: 1: apps/preview/tests/capabilities.spec.ts records the 36.07 fixture as DPR-1 and sends CDP mouse events, but the synthetic click listener asserts only dataset.clicked and activeElement, never event.isTrusted or the measured 36.07px/844.07px physical boundary; the 36.5 fixture is separate and focused/clicked, but neither its rect height nor the separate fractional physical-pixel boundary is asserted explicitly; unmet: apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts => apps/preview/tests/capabilities.spec.ts records the 36.07 fixture as DPR-1 and sends CDP mouse events, but the synthetic click listener asserts only dataset.clicked and activeElement, never event.isTrusted or the measured 36.07px/844.07px physical boundary; the 36.5 fixture is separate and focused/clicked, but neither its rect height nor the separate fractional physical-pixel boundary is asserted explicitly

## acceptance

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts
- apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes — proven by apps/preview/tests/capabilities.spec.ts
