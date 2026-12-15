---
id: x-5e63715d
title: "Tolerate subpixel mobile viewport edges while preserving real clipping detection"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:58:41.781Z
---

# x-5e63715d — Tolerate subpixel mobile viewport edges while preserving real clipping detection

## goal

Make mobile capability reachability robust to fractional viewport rounding without hiding actual clipping, and prove the control remains focusable and clickable after scroll.

## why

The brand 390x844 capability case intermittently reports bottom edges 844.063 or 844.070 from device-pixel rounding; current strict comparison can reject an operable control.

## non-goals

- No CSS or production layout changes unless a real interaction failure is demonstrated
- No broad browser or release CI rerun
- No weakening of ancestor clipping detection

## slices

- global_gate: none

### S1 — Add physical-pixel tolerance to capability reachability diagnostics
- **Status**: review
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed"
  - "apps/preview/tests/capabilities.spec.ts: the synthetic genuinely clipped control remains reported with its ancestor and viewport diagnostics"
  - "apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes"
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail`, `bun run typecheck`, and `bun run validate` pass"
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- criterion-evidence: 3 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- criterion-evidence: 4 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- ledger: {"activeMs":95741,"agent":"gpt-5.6-luna","at":"2026-12-15T21:06:07.741Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-5e63715d-S1/tolerate-subpixel-mobile-viewport-edges-while","wallMs":95741}
- shipped-in: `b806f10f885d`
- review-state: in_review
- review-implementer: gpt-5.6
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- criterion-evidence: 3 pass apps/preview/tests/capabilities.spec.ts @b21bda8
- criterion-evidence: 4 pass apps/preview/tests/capabilities.spec.ts @b21bda8

## acceptance

- apps/preview/tests/capabilities.spec.ts: the synthetic 0.07 CSS-pixel overflow at DPR 1 and fractional physical-pixel boundary are accepted as reachable only when focus and click succeed
- apps/preview/tests/capabilities.spec.ts: the synthetic genuinely clipped control remains reported with its ancestor and viewport diagnostics
- apps/preview/tests/capabilities.spec.ts: the real template merge control is focused, scrolled into view, and clicked successfully at 390x844 across supported themes
- `bun test apps/preview/tests/capabilities.spec.ts --bail`, `bun run typecheck`, and `bun run validate` pass

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-15T20:58:47.978Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-5e63715d-all/work"}
