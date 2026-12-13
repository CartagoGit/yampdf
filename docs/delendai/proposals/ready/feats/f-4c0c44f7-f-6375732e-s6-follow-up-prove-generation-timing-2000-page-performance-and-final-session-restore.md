---
id: f-4c0c44f7
title: "f-6375732e S6 follow-up: Prove generation timing, 2000-page performance and final-session restore"
kind: feat
status: ready
type: proposal
track: preview
date: 2026-12-13
follows: f-6375732e S6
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
- **Status**: pending
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`, `new:apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and Scenario final PDF publication records generation duration from a monotonic start/end pair and exact byte length from the final bytes, displays the exact numeric human byte value plus duration, and persists the same values through `/api/session` reload/restore without remeasurement or fabrication. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/repeat.spec.ts, apps/preview/tests/sdk-media.spec.ts, apps/preview/tests/performance.spec.ts"

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and Scenario final PDF publication records generation duration from a monotonic start/end pair and exact byte length from the final bytes, displays the exact numeric human byte value plus duration, and persists the same values through `/api/session` reload/restore without remeasurement or fabrication.
