---
id: x-795bb6b4
title: "Show generation and viewer timings for buffered and file-backed Preview renders"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:27:33.055Z
---

# x-795bb6b4 — Show generation and viewer timings for buffered and file-backed Preview renders

## goal

Show localized generation and viewer timings for buffered and file-backed final documents.

## why

Buffered final render currently displays an unlabeled server duration. File-backed output already distinguishes generation from initial viewer render.

## non-goals

- Change the timing presentation for other status messages or restored publications.

## slices

- global_gate: none

### S1 — Measure and label the viewer load consistently across final render paths
- **Status**: review
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `new:apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing generation and viewer labels for every successful final render. Time the preparation and publish operations, including any repaint after a stale raster, with a separate interval around the range viewer setup and first render. Keep the receipt generation duration and exclude source hashing, server commit and publication verification from the viewer metric.
- acceptance:
  - "`bun test apps/preview/tests/preview-command-timing.spec.ts --bail` proves both localized timing labels for buffered rendering, buffered repaint and range-backed rendering, and verifies that verification and commit delays are excluded."
  - "`bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'app validates empty HTML before fetch and separates transport from viewer failures' --bail` preserves preparation, commit and visibility ordering."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/preview-command-timing.spec.ts @e2462a5
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @e2462a5
- ledger: {"activeMs":440425,"agent":"gpt-6.2-sol","at":"2026-12-13T11:36:23.425Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-795bb6b4-S1/show-generation-and-viewer-timings-for-buffered","wallMs":440425}
- shipped-in: `e2462a5fd541`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail apps/preview/tests/preview-command-timing.spec.ts @e2462a5
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @e2462a5

## acceptance

- `bun test apps/preview/tests/preview-command-timing.spec.ts --bail` proves both localized timing labels for buffered rendering, buffered repaint and range-backed rendering, and verifies that verification and commit delays are excluded.
- `bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'app validates empty HTML before fetch and separates transport from viewer failures' --bail` preserves preparation, commit and visibility ordering.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:27:40.055Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-795bb6b4-all/work"}
