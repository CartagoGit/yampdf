---
id: x-e4e16fd6
title: "Measure aligned Preview workbench headers after their entrance animations"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:31:47.583Z
shipped-in:
  - "12343f273de2"
---

# x-e4e16fd6 — Measure aligned Preview workbench headers after their entrance animations

## goal

Read desktop header geometry only after both workbench panels have reached their final rendered positions.

## why

Exact cumulative CI run 49305763485 / job 151714478549 failed its 1280px design acceptance with editor and result titles aligned but a 2.50px toolbar offset. Panels deliberately run the same rise animation with 40ms and 90ms delays. The test samples absolute rects after a fixed 40ms editor interaction wait without awaiting either entrance animation.

## non-goals

- Remove interaction motion, hide stable geometry defects or increase the existing one-pixel tolerance.

## slices

- global_gate: none

### S1 — Wait on both owned panel entrance animations before geometry capture
- **Status**: done
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing bounded browser polling helper to wait on the two panels' own finite entrance animations before obtaining their absolute rectangles. Preserve the strict title and toolbar alignment checks, mobile stacked handling and reduced-motion behavior.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'template/data studio is operable'` passes the existing desktop and mobile geometry assertions with the pinned managed browser."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @33bd8f8
- ledger: {"activeMs":206480,"agent":"gpt-6-luna","at":"2026-12-14T14:42:54.480Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-e4e16fd6-S1/wait-for-preview-panel-entrance-before-geometry","wallMs":206480}
- shipped-in: `12343f273de2`
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @33bd8f8
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @33bd8f8
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @33bd8f8
- review-log: approved by mai-code-2-flash — verified at 12343f273de2, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact named command in G62 at shipped-in (after the in-unit cargo build of yampdf-engine/yampdf-worker):3 pass /20 filtered /0 fail, exit0 (82.48s,480 … (2) bun run typecheck exit0 AND bun run validate PASS exit0 in G62 at shipped-in12343f273de2 — Gate e2e satisfied:3/3 patterned geometry tests green (480 expect() calls) plus zero-exit typecheck and validate. Candidate12343f273de2 verified ancestor of G62 HEAD. Single-file slice (design.spec.ts); competing suites0 at start.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'template/data studio is operable'` passes the existing desktop and mobile geometry assertions with the pinned managed browser.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T14:31:51.613Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-e4e16fd6-all-G2/work"}
