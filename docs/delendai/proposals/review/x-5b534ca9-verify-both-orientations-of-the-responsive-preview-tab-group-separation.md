---
id: x-5b534ca9
title: "Verify both orientations of the responsive Preview tab group separation"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:53:09.443Z
---

# x-5b534ca9 — Verify both orientations of the responsive Preview tab group separation

## goal

Keep the full browser acceptance strict when the secondary tabs intentionally wrap below the primary tabs on narrow screens.

## why

Hosted Preview on 7de5674d successfully produced and inspected the exact final PDF at 390px. Its only failing value in the long replay was a desktop-horizontal gap assertion, while x-ef9cf3fb makes both tab groups visible in two rows on mobile. The focused real responsive geometry suite passed the expected mobile layout.

## non-goals

- Keep the physical tab layout, publication, render, export, PDF measurements and unrelated replay assertions unchanged.

## slices

- global_gate: none

### S1 — Measure the gap horizontally in one row and vertically in wrapped rows
- **Status**: pending
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Read live control rectangles and require real separation along the current layout axis. Preserve desktop gap rigor and every existing PDF nonblank, responsive, orientation, publication and export assertion. Match the native Chrome behavior in the complete Preview suite.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @35981bd
- ledger: {"activeMs":69965,"agent":"gpt-6.2-sol","at":"2026-12-11T20:10:34.965Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5b534ca9-S1/verify-wrapped-preview-tab-separation","wallMs":69965}
- shipped-in: `149cd042966e`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` verifies the final PDF stays nonblank across tabs, templates, reload and hot reload on both desktop and wrapped mobile widths.
- `bun run typecheck` and `bun run validate` exit 0.
