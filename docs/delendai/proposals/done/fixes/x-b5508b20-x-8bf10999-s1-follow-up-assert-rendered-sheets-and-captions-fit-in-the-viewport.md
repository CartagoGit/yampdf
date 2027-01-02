---
id: x-b5508b20
title: "x-8bf10999 S1 follow-up: Assert rendered sheets and captions fit in the viewport"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
follows: x-8bf10999 S1
shipped-in:
  - "d4a43a5c5259"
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
- **Status**: done
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves the continuity scenario passes at desktop and mobile widths with no full-document overflow, plus the same subsequent zoom, publication and download behavior. — proven by apps/preview/tests/browser.spec.ts"
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet|2000-page viewer mounts' --bail` preserves small mixed-size and large bounded-rendering coverage. — proven by apps/preview/tests/browser.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @e4c1a17
- criterion-evidence: 2 pass apps/preview/tests/performance.spec.ts @e4c1a17
- ledger: {"activeMs":82474,"agent":"gpt-6-luna","at":"2026-12-15T17:05:01.474Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-b5508b20-S1/assert-rendered-preview-sheets","wallMs":1157474}
- shipped-in: `d4a43a5c5259`
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @e4c1a17
- criterion-evidence: 2 pass apps/preview/tests/performance.spec.ts @e4c1a17
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @e4c1a17
- criterion-evidence: 2 pass apps/preview/tests/performance.spec.ts @e4c1a17
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @e4c1a17
- criterion-evidence: 2 pass apps/preview/tests/performance.spec.ts @e4c1a17
- review-log: approved by gpt-5.6-luna — verified at d4a43a5c5259, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) retained pinned-engine browser receipt passed 2/2 continuity tests (1440px and 390px), 0 failures, 8 assertions, with final PDF nonblank through tabs/templates… (2) retained performance receipt passed 2/2 tests, 0 failures, 29 assertions: mixed-format Fit Document coverage and bounded 2000-page viewer with at most nine can… — Independent gpt-5.6-luna review in G49. Exact source d4a43a5c5259 reviewed; pinned browser hash a471489f... verified. Prior stale-base attempt was superseded; restored literal receipts are green. bun run validate passed. Approval scoped to x-b5508b20 S1; no release certification claim.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank through tabs, templates, reload and hot reload' --bail` proves the continuity scenario passes at desktop and mobile widths with no full-document overflow, plus the same subsequent zoom, publication and download behavior.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet|2000-page viewer mounts' --bail` preserves small mixed-size and large bounded-rendering coverage.
