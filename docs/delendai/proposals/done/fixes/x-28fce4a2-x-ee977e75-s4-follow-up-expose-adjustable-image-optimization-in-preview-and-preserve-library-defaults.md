---
id: x-28fce4a2
title: "x-ee977e75 S4 follow-up: Expose adjustable image optimization in Preview and preserve library defaults"
kind: fix
status: done
type: proposal
track: pdf
date: 2026-12-13
follows: x-ee977e75 S4
shipped-in:
  - "f4782f8f118d"
---

# x-28fce4a2 — x-ee977e75 S4 follow-up: Expose adjustable image optimization in Preview and preserve library defaults

## goal

Meet the criteria mai-code-2-flash found unmet in x-ee977e75 S4:

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors.: the spec failed at `browser target timeout reaps Chrome and removes its profile`: test timed out after 5000ms and the runner killed 1 dangling Chrome process.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves Preview render, renderBatch and repeat jobs carry the selected none/lossless/lossy object while omitted public library calls resolve to lossless.: the 18-built-ins viewport matrix failed with `Inspected target navigated or closed` before the performance suite could complete.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and qualityPercent 1/50/100 produces deterministic selected policies, strictly smaller whole PDFs or original-byte fallback, exact byte/session identity and the shared corpus fidelity gate.: the suite bailed at the 18-built-ins CDP target closure, so the quality/size/session/corpus assertions were not reached.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.: the aggregate suite cannot pass until the browser/performance failures are fixed; tsc and validate passed independently.

## why

The review of x-ee977e75 S4 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-ee977e75: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Expose adjustable image optimization in Preview and preserve library defaults
- **Status**: done
- **Files**: `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_options.scss`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `docs/planning/07-preview.md`, `docs/quality.md`, `new:apps/preview/src/client/image-optimization.model.ts`, `new:apps/preview/src/client/image-optimization.ui.ts`, `new:apps/preview/src/client/components/image-optimization.component.tsx`, `apps/preview/templates/report.template.json`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts"
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves Preview render, renderBatch and repeat jobs carry the selected none/lossless/lossy object while omitted public library calls resolve to lossless. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts"
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and qualityPercent 1/50/100 produces deterministic selected policies, strictly smaller whole PDFs or original-byte fallback, exact byte/session identity and the shared corpus fidelity gate. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts"
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts"
- shipped-in: `f4782f8f118d`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-16c9dfe4
- review-log: requested_changes by mai-code-2-flash — Unmet: `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts: The 1440px and 390px browser assertions prove lossless/none/lossy visibility, slider/…; unmet: `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/document-state.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/projection.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts => The 1440px and 390px browser assertions prove lossless/none/lossy visibility, slider/number sync, bilingual copy, tab persistence and the lossy repeated policy. They do not dispatch keyboard interaction for the segmented control or quality inputs, and no image-optimization-specific assertion proves a failed render preserves the last visible final PDF; the suite instead has a separate general SCSS/CSS failure test with publication SHA retention.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves Preview render, renderBatch and repeat jobs carry the selected none/lossless/lossy object while omitted public library calls resolve to lossless.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and qualityPercent 1/50/100 produces deterministic selected policies, strictly smaller whole PDFs or original-byte fallback, exact byte/session identity and the shared corpus fidelity gate.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.
