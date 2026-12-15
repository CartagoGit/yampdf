---
id: x-16c9dfe4
title: "x-28fce4a2 S1 follow-up: Expose adjustable image optimization in Preview and preserve library defaults"
kind: fix
status: review
type: proposal
track: pdf
date: 2026-12-15
follows: x-28fce4a2 S1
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
- **Status**: review
- **Files**: `apps/preview/src/client/components/image-optimization.component.tsx`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @b4905a5
- ledger: {"activeMs":586500,"agent":"gpt-6-luna","at":"2026-12-15T08:44:49.500Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-16c9dfe4-S1/preview-quality-keyboard-and-retention","wallMs":1301500}
- shipped-in: `6c942b0c1cf1`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @b4905a5

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts
