---
id: f-a9d297cd
title: "Measure and shorten the Preview path to its first visible PDF page"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T10:28:16.363Z
shipped-in:
  - "cbd2fd427cc86247996c3c05be8ce6bc6a313a61"
  - "b0a4e7c08a1267df4d2c21517a7915a37e9399ce"
---

# f-a9d297cd — Measure and shorten the Preview path to its first visible PDF page

## goal

Measure the browser work, PDF transfer and canvas paint on the Preview critical path, then reduce the dominant avoidable phase while retaining exact publication and viewer behavior.

## why

The current managed Chrome design proof at develop f088fcc2e reported first canvas at 4047 ms on desktop and 3440 ms on mobile, with 22 completed requests and 1322261 encoded bytes at each viewport. A separate mobile native final render measured 2238 ms. These are sample observations under concurrent work. The previous f-61e58d62 split optional editor modules successfully, and f-6375732e measures final publication. The remaining startup time needs phase attribution before a further change can be justified.

## non-goals

- Replacing the native PDF renderer, PDF.js or the current Preact shell.
- Changing which final artifact is counted, displayed or exported.
- Using a machine-independent wall-clock threshold in CI.

## slices

- global_gate: none

### S1 — Add reproducible phase-specific startup measurements
- **Status**: done
- **Files**: `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Extend the existing managed-browser proof. Measure navigation and bundle readiness, first PDF response headers and body completion, PDF.js worker and first canvas availability, and final-generation duration separately. Capture cold isolated browser profiles and warm visits at desktop and mobile, with source commit, pinned browser, worker and workspace state. Preserve privacy by recording local timings and asset identifiers only. Report individual samples and medians.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts apps/preview/tests/performance.spec.ts --bail` yields distinct cold and warm managed-browser receipts with finite ordered timings, exact tested versions and transfer bytes."
  - "`apps/preview/tests/design.spec.ts` proves that first visible canvas, the loading or draft state and the committed final PDF retain their distinct meanings and publication identities."
- ledger: {"activeMs":622828,"agent":"gpt-6-luna","at":"2026-12-14T11:21:28.828Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-a9d297cd-S1/measure-and-shorten-the-preview-path-to-its","wallMs":1516828}
- shipped-in: `cbd2fd427cc8`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.2-luna
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @bd5e165
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @bd5e165
- review-log: approved by mai-code-2 — verified at cbd2fd427cc8, validate exit 0 and tests 52/53 claimed, no recorded run cited; acceptance 2/2: (1) preview-startup-phase-exact.log: 12 samples at 1440x900 and 390x844, three each cold/warm per viewport; finite ordered navigation, bundle, draft request/header… (2) Exact S1 diff observes an opaque visible first canvas and a draft-prefixed publication with no committed generation, then separately waits for a final generati…
- review-log: resubmitted by gpt-6-luna — resubmitted; delivered again by b0a4e7c08a12; the approvals above judged the delivery it replaced
- review-log: approved by gpt-6.2-luna — verified at b0a4e7c08a12, validate exit 0 and tests 53/54 claimed, no recorded run cited; acceptance 2/2: (1) Exact historical command passed in a detached worktree at b0a4e7c08a1267df4d2c21517a7915a37e9399ce with Bun 1.4.5 and managed browser 158.0.8127.107; receipt c… (2) design.spec.ts passed its startup and publication assertions: first visible canvas had a distinct draft: publication identity, loading/draft state remained sep… — Independent historical rerun: 53 passing, 1 pre-existing opt-in stress skip, 0 failures, 2548 assertions. Exact replacement SHA and pinned managed browser verified. Prior mai-code-2 approval is preserved; this is the append-only replacement approval.
- review-attribution: gpt-6-luna from commit b0a4e7c08a12 names refs/heads/wip/implement/gpt-6-luna/f-a9d297cd-S2/measure-and-shorten-the-preview-path-to-its (b0a4e7c08a1267df4d2c21517a7915a37e9399ce), opened by gpt-6.2-luna

### S2 — Remove avoidable work from the measured critical path
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `libs/native/native.helper.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Select the smallest optimization justified by S1. Keep final and draft isolation, lazy editor tools, page windowing, full downloads and truthful timing. Use the existing document state and verified asset manifest. Measure before and after against the same controlled cold and warm fixtures. Use ordered requests and verified byte/work budgets as regression gates.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts apps/preview/tests/performance.spec.ts --bail` produces before and after receipts that identify the reduced phase and the confirmed reduction in work or bytes under the same corpus and pinned toolchain."
  - "`bun test apps/preview/tests/browser.spec.ts apps/preview/tests/capabilities.spec.ts --bail` verifies desktop and mobile layouts across brand, light and dark themes, including delayed requests, stale results, cancellation and exports."
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @a945900
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @a945900
- ledger: {"activeMs":729488,"agent":"gpt-6-luna","at":"2026-12-14T12:19:55.488Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-a9d297cd-S2/measure-and-shorten-the-preview-path-to-its","wallMs":1512488}
- shipped-in: `24c4f155b8b6`
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @a945900
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @a945900
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @a945900
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @a945900
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @a945900
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @a945900
- review-log: approved by mai-code-2 — verified at b0a4e7c08a12, validate exit 0 and tests 93/96 claimed, no recorded run cited; acceptance 2/2: (1) preview-startup-s2-control.log and preview-startup-s2-async.log share revision 603bdcd8a0799c06eaf29ea25991e2d7dbf2c0e5, Chrome 158.0.8127.107, workspace and w… (2) exact source 24c4f155b8b6cc17e9304c285704bed6ba852c06 runs design+performance at 53 pass/1 skip/0 fail (2438 assertions) and browser+capabilities at 40 pass/2 … — S2-only independent Mai Code 2 review. Delivered merge b0a4e7c08a1267df4d2c21517a7915a37e9399ce contains the five-file source 24c4f155b8b6cc17e9304c285704bed6ba852c06 implementation tree. Async status remains in-flight deduplicated, releases on completion and aborts on stop; NativeError failures retain operation/message while restoring ENGINE_UNAVAILABLE. No S1 review or product edit.

## acceptance

- `bun test apps/preview/tests/design.spec.ts apps/preview/tests/performance.spec.ts --bail` yields distinct cold and warm managed-browser receipts with finite ordered timings, exact tested versions and transfer bytes.
- `apps/preview/tests/design.spec.ts` proves that first visible canvas, the loading or draft state and the committed final PDF retain their distinct meanings and publication identities.
- `bun test apps/preview/tests/design.spec.ts apps/preview/tests/performance.spec.ts --bail` produces before and after receipts that identify the reduced phase and the confirmed reduction in work or bytes under the same corpus and pinned toolchain.
- `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/capabilities.spec.ts --bail` verifies desktop and mobile layouts across brand, light and dark themes, including delayed requests, stale results, cancellation and exports.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T10:28:21.341Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-a9d297cd-all-G2/preview-cold-start"}
