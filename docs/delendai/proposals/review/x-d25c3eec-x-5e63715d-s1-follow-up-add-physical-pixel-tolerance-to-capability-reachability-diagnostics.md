---
id: x-d25c3eec
title: "x-5e63715d S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-15
follows: x-5e63715d S1
---

# x-d25c3eec — x-5e63715d S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics

## goal

Meet the criteria mai-code-2-flash found unmet in x-5e63715d S1:

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed: apps/preview/tests/capabilities.spec.ts does not explicitly prove DPR 1 or assert measured 0.07 CSS-pixel overflow, does not cover a fractional physical-pixel boundary at high/fractional DPR, does not assert focus success for the synthetic fixture, and uses HTMLElement.click() rather than a genuine pointer click
- apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes: apps/preview/tests/capabilities.spec.ts scrolls/focuses/measures templateOpenMergeDialog in each theme, but it does not click that real merge control for each theme at 390x844; the only merge launch.click is later for the reset brand theme and is a programmatic DOM click, not a measured physical-pointer action
- `bun test apps/preview/tests/capabilities.spec.ts --bail`, `bun run typecheck`, and `bun run validate` pass: independent bun test apps/preview/tests/capabilities.spec.ts --bail and bun run typecheck runs were denied by the environment before execution, so the two receipt commands are not independently demonstrated even though standalone delendai validate exited 0

## why

The review of x-5e63715d S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-5e63715d: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Add physical-pixel tolerance to capability reachability diagnostics
- **Status**: review
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts"
  - "apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes — proven by apps/preview/tests/capabilities.spec.ts"
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail`, `bun run typecheck`, and `bun run validate` pass — proven by apps/preview/tests/capabilities.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @471b65e
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @471b65e
- criterion-evidence: 3 pass apps/preview/tests/capabilities.spec.ts @471b65e
- ledger: {"activeMs":81151,"agent":"gpt-5.6-luna","at":"2026-12-15T21:27:08.151Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-d25c3eec-S1/x-5e63715d-s1-follow-up-add-physical-pixel","wallMs":81151}
- shipped-in: `71ecc53b8ff9`
- review-state: in_review
- review-implementer: gpt-5.6
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @471b65e
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @471b65e
- criterion-evidence: 3 pass apps/preview/tests/capabilities.spec.ts @471b65e

## acceptance

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed
- apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes
- `bun test apps/preview/tests/capabilities.spec.ts --bail`, `bun run typecheck`, and `bun run validate` pass
