---
id: x-563f2e9d
title: "Fit the Preview document to its actual virtual viewport"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T09:07:03.451Z
shipped-in:
  - "c3b0ba8fe994"
---

# x-563f2e9d — Fit the Preview document to its actual virtual viewport

## goal

Fit a small mixed-size PDF inside the viewer with its page labels and spacing, and keep large documents navigable at the existing minimum zoom.

## why

The reader fits the PDF point heights into the entire viewport, then the virtual layout adds fixed labels, gaps, and one-pixel minimum surfaces. A three-page mixed fixture produces a 686 CSS px scroll track in a 600 CSS px content box. The earlier reader acceptance promised to fit all three numbered pages without scrolling. The current reader and performance scenarios exercise the scale and raster budget without asserting that viewport contract.

## non-goals

- Change PDF bytes, publication identity, page limits, the virtual scroll cap, the zoom bounds, or the canvas budget.
- Introduce a persistent fit mode or broaden the behavior of Fit Width and Fit Page.

## slices

- global_gate: none

### S1 — Use the same geometry for Fit Document and the virtual scroll track
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/components/pdf-viewer-layout.helper.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Derive the document fit from the virtual layout's fallback and measured geometry, the CSS-defined gap and label size, and the viewer content box after padding and borders. Count one label per page, one gap between pages, and the existing minimum CSS surface height. Reuse the layout's scale and spacing rules; evaluate aggregated fallback and measured entries with a bounded search or an equivalent exact solve. Keep at least the existing zoom floor when no scale can fit. Fit remains a one-shot command and uses the existing zoom, scroll anchor, page jump and raster scheduling paths.
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` proves the focused reader unit regression fits one page without a trailing gap and three mixed-size pages into a 600 CSS px viewport. It covers the widest-page constraint, a subpixel surface that is clamped to one CSS pixel, and a 400000-page sparse layout whose scroll track remains bounded and whose last page remains reachable."
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet' --bail` proves a pinned browser renders one small mixed-size publication and clicks Fit Document from a zoom that initially overflows. Once the same publication's layout settles, all numbered sheets in the mixed gallery publication fit with at most one CSS pixel of rounding, including their labels and gaps, and the viewer has neither vertical nor horizontal scroll overflow. Subsequent manual zoom in and scrolling take effect without the fit reapplying; the same PDF remains published."
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts' --bail` proves the existing 2000-page browser scenario asserts the actual minimum zoom and remaining scroll range when fixed spacing alone exceeds the viewport, then exercises manual zoom and a deep page jump or scroll with the existing nine-canvas budget."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @f661c42
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @f661c42
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @f661c42
- ledger: {"activeMs":450824,"agent":"gpt-6.2-sol","at":"2026-12-13T09:19:09.824Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-563f2e9d-S1/fit-the-preview-document-to-its-actual-virtual","wallMs":450824}
- shipped-in: `c3b0ba8fe994`
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @f661c42
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @f661c42
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @f661c42
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: x-27708a4d
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @f661c42
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @f661c42
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @f661c42
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @f661c42
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @f661c42
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @f661c42
- review-log: requested_changes by mai-code-2-flash — S1 changes in G12: reader 32/32, 2000-page browser 1/1, validate PASS and typecheck exit 0; Fit Document mixed-publication browser case timed out before assertions.; unmet: `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet' --bail` proves a pinned browser renders one small mixed-size publication and clicks Fit Document from a zoom that initially overflows. Once the same publication's layout settles, all numbered sheets in the mixed gallery publication fit with at most one CSS pixel of rounding, including their labels and gaps, and the viewer has neither vertical nor horizontal scroll overflow. Subsequent manual zoom in and scrolling take effect without the fit reapplying; the same PDF remains published. => the named test timed out with `Browser condition timed out: ` while waiting for the mixed publication publication/settling state; the Fit assertions were not reached.

## acceptance

- `bun test apps/preview/tests/reader.spec.ts --bail` proves the focused reader unit regression fits one page without a trailing gap and three mixed-size pages into a 600 CSS px viewport. It covers the widest-page constraint, a subpixel surface that is clamped to one CSS pixel, and a 400000-page sparse layout whose scroll track remains bounded and whose last page remains reachable.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern 'Fit Document shows every mixed-format sheet' --bail` proves a pinned browser renders one small mixed-size publication and clicks Fit Document from a zoom that initially overflows. Once the same publication's layout settles, all numbered sheets in the mixed gallery publication fit with at most one CSS pixel of rounding, including their labels and gaps, and the viewer has neither vertical nor horizontal scroll overflow. Subsequent manual zoom in and scrolling take effect without the fit reapplying; the same PDF remains published.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts' --bail` proves the existing 2000-page browser scenario asserts the actual minimum zoom and remaining scroll range when fixed spacing alone exceeds the viewport, then exercises manual zoom and a deep page jump or scroll with the existing nine-canvas budget.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T09:07:09.784Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-563f2e9d-all/work"}
