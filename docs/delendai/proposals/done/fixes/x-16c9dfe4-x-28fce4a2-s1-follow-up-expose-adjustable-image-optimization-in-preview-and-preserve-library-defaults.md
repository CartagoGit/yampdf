---
id: x-16c9dfe4
title: "x-28fce4a2 S1 follow-up: Expose adjustable image optimization in Preview and preserve library defaults"
kind: fix
status: done
type: proposal
track: pdf
date: 2026-12-15
follows: x-28fce4a2 S1
shipped-in:
  - "725aa05be9ae24bbfcf21c29d4a347bc3fe8c6a6"
---

# x-16c9dfe4 — x-28fce4a2 S1 follow-up: Expose adjustable image optimization in Preview and preserve library defaults

## goal

Meet the criteria mai-code-2-flash found unmet in x-28fce4a2 S1:

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts: The 1440px and 390px browser assertions prove lossless/none/lossy visibility, slider/number sync, bilingual copy, tab persistence and the lossy repeated policy. They do not dispatch keyboard interaction for the segmented control or quality inputs, and no image-optimization-specific assertion proves a failed render preserves the last visible final PDF; the suite instead has a separate general SCSS/CSS failure test with publication SHA retention.

## why

The review of x-28fce4a2 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-28fce4a2: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Expose adjustable image optimization in Preview and preserve library defaults
- **Status**: done
- **Files**: `apps/preview/src/client/components/image-optimization.component.tsx`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @b4905a5
- ledger: {"activeMs":586500,"agent":"gpt-6-luna","at":"2026-12-15T08:44:49.500Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-16c9dfe4-S1/preview-quality-keyboard-and-retention","wallMs":1301500}
- shipped-in: `6c942b0c1cf1`
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @b4905a5
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @b4905a5
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @b4905a5
- review-log: approved by mai-code-2-flash — verified at 725aa05be9ae, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) '`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warn… — Owned worktree physical copies verified: worker 13dade909b271719c491f0381321d1d2c375b7f2e1f5b1fd8bb29f95feeca3b5, engine f78e3c297d4551dc9f51c1e55e1c0dc0e140a1d165d6370e79a6fe4161ae5205, Chrome b47c4d3973e01c41a2cd72b36e44c9140c364fa44739e6cc59faea3c3e769614, lock 64f8a66ab122c04db8bc501b2e36ce5865b62804d960a6fc51e7c59403db0924. Live: 2 pass, 18 assertions, 0 fail. Retained whole-suite receipt: 39 pass, 2 optional-SDK skips, 0 fail, 192 assertions. bun run validate PASS; bun run typecheck PASS.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts
