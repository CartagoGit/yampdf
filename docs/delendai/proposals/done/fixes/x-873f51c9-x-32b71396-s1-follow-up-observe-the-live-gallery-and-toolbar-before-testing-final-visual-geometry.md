---
id: x-873f51c9
title: "x-32b71396 S1 follow-up: Observe the live gallery and toolbar before testing final visual geometry"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
follows: x-32b71396 S1
shipped-in:
  - "e7b8f355d305"
---

# x-873f51c9 — x-32b71396 S1 follow-up: Observe the live gallery and toolbar before testing final visual geometry

## goal

Meet the criteria mai-code-2-flash found unmet in x-32b71396 S1:

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels.: Two runs in G20: run 1 failed at 1280px with "Browser scenario timed out while polling result" (110179 ms) after 1440 passed; run 2 failed at 1440px (111581 ms) while 1280 and 390 passed. The scenario still hangs intermittently, so the settled-gallery/toolbar observation is not reliable at all three widths in one run.

## why

The review of x-32b71396 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-32b71396: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Observe the live gallery and toolbar before testing final visual geometry
- **Status**: done
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels. — proven by apps/preview/tests/design.spec.ts"
- shipped-in: `e7b8f355d305`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at e7b8f355d305, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 1/1: (1) exact requested design test passed 3/3 across 1440, 1280 and 390 CSS pixels with 483 assertions and 0 failures; pinned Chromium 158.0.8127.107 was used — Independent gpt-5.6-luna review in G53. Exact source e7b8f355d305 reviewed; fresh literal target passed all three widths, typecheck and validate passed. Approval scoped to x-873f51c9 S1; no release certification claim.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels.
