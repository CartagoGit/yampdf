---
id: f-4c0c44f7
title: "f-6375732e S6 follow-up: Prove generation timing, 2000-page performance and final-session restore"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-6375732e S6
shipped-in:
  - "455066e5dc39"
---

# f-4c0c44f7 — f-6375732e S6 follow-up: Prove generation timing, 2000-page performance and final-session restore

## goal

Meet the criteria mai-code-2-flash found unmet in f-6375732e S6:

- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and Scenario final PDF publication records generation duration from a monotonic start/end pair and exact byte length from the final bytes, displays the exact numeric human byte value plus duration, and persists the same values through `/api/session` reload/restore without remeasurement or fabrication.: Ran once; 30 tests passed including browser restores the final session and header template selection, then the named command exited 1 in its teardown orphan assertion at apps/preview/tests/preview.spec.ts:169 because an owned chrome-headless-shell with --window-size=390,844 and profile performance-browser-JNZTda remained alive. The named command therefore did not exit 0.

## why

The review of f-6375732e S6 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-6375732e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Prove generation timing, 2000-page performance and final-session restore
- **Status**: done
- **Files**: `new:libs/native/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.test.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and Scenario final PDF publication records generation duration from a monotonic start/end pair and exact byte length from the final bytes, displays the exact numeric human byte value plus duration, and persists the same values through `/api/session` reload/restore without remeasurement or fabrication. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/repeat.spec.ts, apps/preview/tests/sdk-media.spec.ts, apps/preview/tests/performance.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @05bfefe
- ledger: {"activeMs":512073,"agent":"gpt-6-luna","at":"2026-12-14T09:34:50.073Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-4c0c44f7-S1/scope-preview-engine-teardown","wallMs":1338073}
- shipped-in: `455066e5dc39`
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @05bfefe
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @05bfefe
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @05bfefe
- review-log: approved by mai-code-2-flash — verified at 455066e5dc39, validate exit 0 and tests 114/117 claimed, no recorded run cited; acceptance 1/1: (1) Ran the exact named command in G58:30 pass /2 skip /0 fail, exit0 (102.6s,673 expect() calls; skips are the manifest-gated selected-SDK cases) — the Scenario f… — Candidate455066e5dc39 verified ancestor of G58 HEAD. Gate e2e satisfied by114 pass /3 skip /0 fail across the five declared vehicles (the two skips are manifest-gated SDK cases unrelated to this line). Engine and worker prebuilt in-unit from earlier claims in this unit. Stale criterion-evidence none in payload.

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and Scenario final PDF publication records generation duration from a monotonic start/end pair and exact byte length from the final bytes, displays the exact numeric human byte value plus duration, and persists the same values through `/api/session` reload/restore without remeasurement or fabrication.
