---
id: x-b5508b20
title: "x-8bf10999 S1 follow-up: Assert rendered sheets and captions fit in the viewport"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-13
follows: x-8bf10999 S1
---

# x-b5508b20 — x-8bf10999 S1 follow-up: Assert rendered sheets and captions fit in the viewport

## goal

Meet the criteria mai-code-2-flash found unmet in x-8bf10999 S1:

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves the continuity scenario passes at desktop and mobile widths with no full-document overflow, plus the same subsequent zoom, publication and download behavior.: browser pattern timed out at 1440px in Browser condition timed out wait before continuation assertions ran
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet|2000-page viewer mounts' --bail` preserves small mixed-size and large bounded-rendering coverage.: performance pattern bailed at Fit Document mixed-publication wait with Browser condition timed out before 2000-page assertions ran

## why

The review of x-8bf10999 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-8bf10999: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Assert rendered sheets and captions fit in the viewport
- **Status**: pending
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves the continuity scenario passes at desktop and mobile widths with no full-document overflow, plus the same subsequent zoom, publication and download behavior. — proven by apps/preview/tests/browser.spec.ts"
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet|2000-page viewer mounts' --bail` preserves small mixed-size and large bounded-rendering coverage. — proven by apps/preview/tests/browser.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @e4c1a17
- criterion-evidence: 2 pass apps/preview/tests/performance.spec.ts @e4c1a17

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves the continuity scenario passes at desktop and mobile widths with no full-document overflow, plus the same subsequent zoom, publication and download behavior.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet|2000-page viewer mounts' --bail` preserves small mixed-size and large bounded-rendering coverage.
