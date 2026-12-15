---
id: f-bdc4274f
title: "Keep the Preview viewer bounded across the entire PDF"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T13:12:31.325Z
shipped-in:
  - "0440bcac24ed8a776fad8c6618af23b11c563dc6"
  - "7cb8d9b09797674d16cd4012cbd725bf2c48785b"
---

# f-bdc4274f — Keep the Preview viewer bounded across the entire PDF

## goal

Allow people to navigate the exact published PDF at high page counts with bounded mounted sheets, stable zoom and accurate current-page state.

## why

The current controller bounds raster canvases but creates one figure per page, copies full geometry and spreads page-sized arrays into variadic calls. The browser test currently requires 2,000 sheets and inspects a figure before navigating to it. This prevents a reliable viewer for the exact large PDFs the project exports.

## non-goals

- Do not impose a new PDF or export limit, truncate content, derive total pages from mounted nodes or silently alter the existing file export.
- Do not change the PDF generation backend, reset accessible navigation, or weaken abort semantics for replaced publications.

## slices

- global_gate: none

### S1 — Index physical page geometry and bounded logical scrolling
- **Status**: done
- **Files**: `new:apps/preview/src/client/components/pdf-viewer-layout.helper.ts`, `new:apps/preview/tests/viewer-layout.spec.ts`
- **Gate**: type
- **Decisions**: Use a uniform fallback without per-page allocation, and an indexed mixed-height representation when authoritative dimensions are supplied. Choose one coordinate model for mount range, scroll-to-page, navigation, zoom anchor and active page. Bound the physical scroll track below browser layout limits and map to a logical total using monotonic clamped transforms. Segment or re-anchor the physical track where needed so a wheel tick remains usable near deep pages. Separate label/gap geometry from zoomed page dimensions. Preserve exact integer page counts and typed invalid-bound handling.
- acceptance:
  - "`bun test apps/preview/tests/viewer-layout.spec.ts --bail` proves first/middle/last navigation on 200,000 pages at supported zoom extremes, mixed orientations, sparse corrected geometry, a bounded physical track and stable round-trip anchors."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/viewer-layout.spec.ts @684531f
- ledger: {"activeMs":736693,"agent":"gpt-6.2-sol","at":"2026-12-12T13:56:12.693Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-bdc4274f-S1/keep-the-preview-viewer-bounded-across-the","wallMs":1823693}
- shipped-in: `0440bcac24ed`
- criterion-evidence: 1 fail apps/preview/tests/viewer-layout.spec.ts @684531f
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/viewer-layout.spec.ts @684531f
- criterion-evidence: 1 fail apps/preview/tests/viewer-layout.spec.ts @684531f
- review-log: approved by mai-code-2 — verified at 0440bcac24ed, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) 10/10 viewer-layout tests passed with 661 assertions across 200k/400k navigation, sparse geometry, physical track and round-trip anchors. (2) bun run typecheck passed; bun run validate reported PASS. — Verified candidate 0440bcac24ed in shared develop. viewer-layout passed 10/10 with 661 assertions across 200k/400k navigation, mixed orientations, sparse geometry, bounded scroll and zoom anchors. bun run typecheck and bun run validate passed.

### S2 — Mount a bounded viewport window and retain exact PDF navigation
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/performance.spec.ts`, `new:apps/preview/tests/viewer-window.spec.ts`
- **Gate**: e2e
- **Decisions**: Reconcile a bounded visible and overscan range keyed by logical page. Render using the existing pixel budget and cancel stale work, preserve accessibility/keyboard and focus across remounts, preserve the current reading anchor on geometry refinements, zoom or resize, and avoid re-copying unchanged output bytes on viewport-only updates when existing ownership permits. Update tests that treated all placeholder figures as product behavior to assert exact total through the current publication and test reproducible direct navigation to an initially unmounted page. Measure the targeted browser independently of native high-volume generation with deterministic fixtures, then verify actual 4,002-page Preview export and actual high-volume integration where available.
- acceptance:
  - "`bun test apps/preview/tests/viewer-window.spec.ts --bail` proves bounded attached figures and canvases at deep navigation, first and last pages, wheel and keyboard movement, mixed geometry, zoom anchor and superseded raster cancellation."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` preserves nonblank rasters, raster budgets and exact full-size download/new-tab publication while bounding viewer DOM."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/viewer-window.spec.ts @4a1fbc9
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @4a1fbc9
- ledger: {"activeMs":599440,"agent":"gpt-6.2-sol","at":"2026-12-12T14:42:22.440Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-bdc4274f-S2/keep-the-preview-viewer-bounded-across-the","wallMs":1891440}
- shipped-in: `baeecebc1348`
- criterion-evidence: 1 fail apps/preview/tests/viewer-window.spec.ts @4a1fbc9
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @4a1fbc9
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/viewer-window.spec.ts @4a1fbc9
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @4a1fbc9
- criterion-evidence: 1 fail apps/preview/tests/viewer-window.spec.ts @4a1fbc9
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @4a1fbc9
- review-log: approved by mai-code-2 — verified at 7cb8d9b09797, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 3/3: (1) 1/1 viewer-window test passed with 19 assertions, including a 400k geometry fixture mounting only the current scroll window. (2) 27 tests passed and 1 real-publication test skipped; 1552 assertions covered 400k preview, built-ins, raster budgets, 2000-page bounded window and exact public… (3) bun run typecheck passed; bun run validate reported PASS. — Verified candidate 7cb8d9b0. viewer-window passed 1/1 with 19 assertions. performance passed 27 tests with 1552 assertions and 1 opt-in skip, including 400k preview, 18 built-ins at 1440/1280/390, 2000-page bounding, raster budgets and exact publication. bun run typecheck and validate passed.

## acceptance

- `bun test apps/preview/tests/viewer-layout.spec.ts --bail` proves first/middle/last navigation on 200,000 pages at supported zoom extremes, mixed orientations, sparse corrected geometry, a bounded physical track and stable round-trip anchors.
- `bun run typecheck` and `bun run validate` pass.
- `bun test apps/preview/tests/viewer-window.spec.ts --bail` proves bounded attached figures and canvases at deep navigation, first and last pages, wheel and keyboard movement, mixed geometry, zoom anchor and superseded raster cancellation.
- `bun test apps/preview/tests/performance.spec.ts --bail` preserves nonblank rasters, raster budgets and exact full-size download/new-tab publication while bounding viewer DOM.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T13:12:48.563Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-bdc4274f-all/work"}
