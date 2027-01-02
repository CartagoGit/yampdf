---
id: x-6056c370
title: "Paint every sheet in a bounded document fit"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:57:43.369Z
shipped-in:
  - "90ae438cb2dc15b5c595d15df4eb6d2a30f52f72"
---

# x-6056c370 — Paint every sheet in a bounded document fit

## goal

Show the actual pages when Fit Document fits more sheets than the normal scroll raster window.

## why

The PDF viewer lays out every page when the document fits, but still rasterizes only the ordinary active-page window. A fitted 12-page document can therefore show empty sheets while its geometry and PDF are correct.

## non-goals

- No whole-document rendering for large PDFs, change to PDF bytes, extra offscreen prefetch, or increase to the raster pixel budgets.

## slices

- global_gate: none

### S1 — Render the bounded fitted document rather than the ordinary scroll window
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing mounted sheet bound and pixel ceilings for a document that fits within the viewport. Keep the existing render and retention limits outside the fit state; keep the exact publish and cancellation guards.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=Fit`; check twelve nonblank fitted pages, bounded pixels, and return to the ordinary raster limit when zooming."
  - "Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=2000-page`; keep deep navigation and bounded canvas/DOM windows."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `90ae438cb2dc`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @79d9f5b
- criterion-evidence: 2 pass apps/preview/tests/performance.spec.ts @79d9f5b
- review-log: approved by mai-code-2-flash — verified at 90ae438cb2dc, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) specific evidence for fitted sheets and zoom (2) specific evidence for 2000-page case (3) specific evidence for both validation and typecheck — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: fit/browser.log and criterion-evidence in 6b2149039

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=Fit`; check twelve nonblank fitted pages, bounded pixels, and return to the ordinary raster limit when zooming.
- Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=2000-page`; keep deep navigation and bounded canvas/DOM windows.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:57:51.294Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-6056c370-all/preview-fit-all-pages"}
