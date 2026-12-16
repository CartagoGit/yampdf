---
id: x-27708a4d
title: "x-563f2e9d S1 follow-up: Use the same geometry for Fit Document and the virtual scroll track"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
follows: x-563f2e9d S1
shipped-in:
  - "c356c180c983"
---

# x-27708a4d — x-563f2e9d S1 follow-up: Use the same geometry for Fit Document and the virtual scroll track

## goal

Meet the criteria mai-code-2-flash found unmet in x-563f2e9d S1:

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet' --bail` proves a pinned browser renders one small mixed-size publication and clicks Fit Document from a zoom that initially overflows. Once the same publication's layout settles, all numbered sheets in the mixed gallery publication fit with at most one CSS pixel of rounding, including their labels and gaps, and the viewer has neither vertical nor horizontal scroll overflow. Subsequent manual zoom in and scrolling take effect without the fit reapplying; the same PDF remains published.: the named test timed out with `Browser condition timed out: ` while waiting for the mixed publication publication/settling state; the Fit assertions were not reached.

## why

The review of x-563f2e9d S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-563f2e9d: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Use the same geometry for Fit Document and the virtual scroll track
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/components/pdf-viewer-layout.helper.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet' --bail` proves a pinned browser renders one small mixed-size publication and clicks Fit Document from a zoom that initially overflows. Once the same publication's layout settles, all numbered sheets in the mixed gallery publication fit with at most one CSS pixel of rounding, including their labels and gaps, and the viewer has neither vertical nor horizontal scroll overflow. Subsequent manual zoom in and scrolling take effect without the fit reapplying; the same PDF remains published. — proven by apps/preview/tests/reader.spec.ts, apps/preview/tests/performance.spec.ts"
- shipped-in: `c356c180c983`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c356c180c983, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g46, engine provisioned, delivery c356c180c983 the pack's single commit, ancestor of… — Single acceptance command executed verbatim in the review worktree; gate e2e = this targeted pinned-browser test (green). Non-goals hold: geometry change is limited to sharing Fit Document's geometry with the virtual scroll track — reader/performance specs unchanged except as declared.

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet' --bail` proves a pinned browser renders one small mixed-size publication and clicks Fit Document from a zoom that initially overflows. Once the same publication's layout settles, all numbered sheets in the mixed gallery publication fit with at most one CSS pixel of rounding, including their labels and gaps, and the viewer has neither vertical nor horizontal scroll overflow. Subsequent manual zoom in and scrolling take effect without the fit reapplying; the same PDF remains published.
