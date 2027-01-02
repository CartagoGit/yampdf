---
id: x-5e51181b
title: "x-4ce90afe S1 follow-up: Add physical-pixel tolerance to capability reachability diagnostics"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
follows: x-4ce90afe S1
shipped-in:
  - "75cdceda1b1d"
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
- **Status**: done
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the shared engine and CDP helpers and retain the accepted exact target/dialog test. Avoid a second source of theme IDs or browser location. Use explicit device metrics, assert physical geometry after the layout has settled, and use one observer to capture trusted pointer/focus/target.
- acceptance:
  - "Run `bun test apps/preview/tests/capabilities.spec.ts --bail`. Independent CDP device metrics cover DPR 1 and DPR 1.5, asserting roughly 0.07 CSS-pixel viewport overflow at DPR 1 and roughly 0.5 CSS-pixel overflow at DPR 1.5 (0.75 physical pixels). Each test asserts measured overflow, the expected clipping classification, hit-testing, focus, exact pointer target and event.isTrusted. The genuinely clipped negative remains rejected with diagnostics."
  - "Run `bun test apps/preview/tests/capabilities.spec.ts --bail` for the real 390x844 merge control under the four themes. Preserve exact-target trusted pointer and dialog-open assertions. In a clean checkout select one verified Chromium executable for prerequisite and launch through the canonical resolver (honor an explicit supported override if used). The focused capability run must not depend on a developer home path and must not skip setup for one binary while attempting to launch another."
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- ledger: {"activeMs":477450,"agent":"gpt-6.2-sol","at":"2026-12-15T22:15:28.450Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5e51181b-S1/x-4ce90afe-s1-follow-up-add-physical-pixel","wallMs":477450}
- shipped-in: `75cdceda1b1d`
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @2ac585c
- review-log: approved by mai-code-2-flash — verified at 75cdceda1b1d, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Independent CDP DPR 1 and 1.5 fixtures measured overflow 0.07 and 0.5 CSS px (0.07 and 0.75 physical px); both were focused, hit-tested, clipped=null, and exac… (2) The real 390x844 merge control passed in brand/light/dark/forest with theme-applied state, clipping=null, focus, hit-test, exact trusted pointerdown/click, and… — Full delivering merge b4019f48217fe20d9fc99be6b88f84a97af9a610; test source 75cdceda1b1d6a2a49b564d8bc9bbeb22ae411b1 exported SHA 7d9ddc27bf462ff073dfe491270c57c60b4661f747d14c5f5836945654884d65. Archived exact replay log x-5e51181b-review-capabilities.log is 8 pass/0 fail/134 expects; runtime digest records Chromium b47c4d3973e01c41a2cd72b36e44c9140c364fa44739e6cc59faea3c3e769614. Direct Bun was denied, so no personal rerun is claimed. Official delendai validate passed in the owned checkout. Historical owner red logs are distinct mechanics: worker-build failure and later ENOENT in implementer worktree; they do not change the exact passing delivery evidence.

## acceptance

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts
- Run `bun test apps/preview/tests/capabilities.spec.ts --bail`. Independent CDP device metrics cover DPR 1 and DPR 1.5, asserting roughly 0.07 CSS-pixel viewport overflow at DPR 1 and roughly 0.5 CSS-pixel overflow at DPR 1.5 (0.75 physical pixels). Each test asserts measured overflow, the expected clipping classification, hit-testing, focus, exact pointer target and event.isTrusted. The genuinely clipped negative remains rejected with diagnostics.
- Run `bun test apps/preview/tests/capabilities.spec.ts --bail` for the real 390x844 merge control under the four themes. Preserve exact-target trusted pointer and dialog-open assertions. In a clean checkout select one verified Chromium executable for prerequisite and launch through the canonical resolver (honor an explicit supported override if used). The focused capability run must not depend on a developer home path and must not skip setup for one binary while attempting to launch another.
