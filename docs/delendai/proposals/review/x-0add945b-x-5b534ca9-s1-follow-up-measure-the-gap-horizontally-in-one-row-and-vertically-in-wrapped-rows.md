---
id: x-0add945b
title: "x-5b534ca9 S1 follow-up: Measure the gap horizontally in one row and vertically in wrapped rows"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-12
follows: x-5b534ca9 S1
---

# x-0add945b — x-5b534ca9 S1 follow-up: Measure the gap horizontally in one row and vertically in wrapped rows

## goal

Meet the criteria mai-code-2-independent-reviewer found unmet in x-5b534ca9 S1:

- `bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths.: At 1440x900 and 390x844, the exact final-PDF browser scenario timed out at `tabs-html` after selecting the HTML tab. The full suite reached 12 passing tests, then failed the 1440px S11 scenario; both exact width reruns reproduced the timeout. This is a failing browser criterion, while `bun run typecheck` and `bun run validate` passed independently.

## why

The review of x-5b534ca9 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-5b534ca9: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Measure the gap horizontally in one row and vertically in wrapped rows
- **Status**: review
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths. — proven by apps/preview/tests/browser.spec.ts"
- shipped-in: `9d7bf974311f`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths.
