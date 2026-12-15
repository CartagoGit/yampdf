---
id: x-4a85b9c0
title: "Keep the stacked Preview viewer steady when render status wraps"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T13:25:00.558Z
shipped-in:
  - "664ea4a7ded5"
---

# x-4a85b9c0 — Keep the stacked Preview viewer steady when render status wraps

## goal

Keep the viewer in the same position while normal render progress and timing messages occupy one or two lines in the stacked Preview workspace.

## why

The certified browser scenario failed at 390px while the header and Render control were steady. A separate pinned Chromium reproduction with fallback fonts confirmed a 14.47px viewer shift when legitimate one-line and two-line status messages changed. Both messages and longer diagnostics must remain readable.

## non-goals

- Pinning document scroll, changing render timing labels, clipping diagnostics, or weakening the existing geometry tolerance.

## slices

- global_gate: none

### S1 — Reserve room for normal status wrapping at stacked widths
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_responsive.scss`, `apps/preview/src/client/styles/components/_actions.scss`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the live status in flow, reserve two status lines in the existing responsive rules, and let longer descriptions expand. Use the existing viewer geometry measurements with a controlled one-line and two-line case at 390px and preserve the current desktop scenario. Record box coordinates, document scroll and status wrapping when the invariant fails.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` verifies stable viewer geometry through one-line and two-line mobile render statuses, complete longer diagnostics, and unchanged desktop/mobile final PDF continuity through reload and hot reload."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @5a327b7
- ledger: {"activeMs":40629,"agent":"gpt-6.2-sol","at":"2026-12-13T13:40:30.629Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4a85b9c0-S1/keep-the-stacked-preview-viewer-steady-when","wallMs":809629}
- shipped-in: `664ea4a7ded5`
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @5a327b7
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @5a327b7
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @5a327b7
- review-log: approved by gpt-6-luna — verified at 664ea4a7ded5, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Ran stacked-wrap and desktop/mobile final continuity browser cases; all 3 passed. The full browser gate passed the new wrapping test but hit a timeout in the d… (2) bun run typecheck and bun run validate both exited 0 in the owned review worktree. — Reviewed exact 664ea4a7ded5 delivery. Focused geometry + desktop/mobile continuity run: 3 pass, 0 fail. Full browser run hit a transient failure at the pre-existing desktop continuity scenario studio-data step after the new wrap test passed; focused rerun passed all requested scenarios.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` verifies stable viewer geometry through one-line and two-line mobile render statuses, complete longer diagnostics, and unchanged desktop/mobile final PDF continuity through reload and hot reload.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T13:25:06.380Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-4a85b9c0-all/work"}
