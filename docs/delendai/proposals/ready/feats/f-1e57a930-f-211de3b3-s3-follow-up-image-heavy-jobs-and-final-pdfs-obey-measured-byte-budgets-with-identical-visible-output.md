---
id: f-1e57a930
title: "f-211de3b3 S3 follow-up: Image-heavy jobs and final PDFs obey measured byte budgets with identical visible output"
kind: feat
status: ready
type: proposal
track: preview
date: 2026-12-13
follows: f-211de3b3 S3
---

# f-1e57a930 — f-211de3b3 S3 follow-up: Image-heavy jobs and final PDFs obey measured byte budgets with identical visible output

## goal

Meet the criteria mai-code-2-flash found unmet in f-211de3b3 S3:

- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and the report fixture remains pixel-equivalent while final PDF bytes are at most 25 percent of the recorded 2.5 MB baseline.: performance suite passed 400k-page and archive-alias corpus checks, then timed out a CDP Runtime.evaluate at recipe publication after 65000 ms before report baseline assertions completed
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a repeated-image sparse document contains each content digest once in the resolved job resources and does not grow linearly per occurrence.: performance suite bailed at recipe publication CDP timeout, so sparse resource assertions were not reached
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and generated size and duration stay exact after success, format, source error and retry.: preview spec failed native auxiliary deadline check: received 961.237ms, expected less than 750ms

## why

The review of f-211de3b3 S3 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-211de3b3: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Image-heavy jobs and final PDFs obey measured byte budgets with identical visible output
- **Status**: pending
- **Files**: `new:core/src/pdf/image_dedup_service.rs`, `new:core/tests/render_image_dedup_spec.rs`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/preview.spec.ts`, `tools/scripts/package/build-package.script.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and the report fixture remains pixel-equivalent while final PDF bytes are at most 25 percent of the recorded 2.5 MB baseline. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts"
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a repeated-image sparse document contains each content digest once in the resolved job resources and does not grow linearly per occurrence. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts"
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and generated size and duration stay exact after success, format, source error and retry. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts"

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and the report fixture remains pixel-equivalent while final PDF bytes are at most 25 percent of the recorded 2.5 MB baseline.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a repeated-image sparse document contains each content digest once in the resolved job resources and does not grow linearly per occurrence.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and generated size and duration stay exact after success, format, source error and retry.
