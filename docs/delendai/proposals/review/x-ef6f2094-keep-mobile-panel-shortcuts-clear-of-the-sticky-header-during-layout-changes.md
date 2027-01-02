---
id: x-ef6f2094
title: "Keep mobile panel shortcuts clear of the sticky header during layout changes"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:21:44.760Z
---

# x-ef6f2094 — Keep mobile panel shortcuts clear of the sticky header during layout changes

## goal

Ensure the selected heading remains readable after keyboard navigation across narrow viewports.

## why

At 390px the heading can settle 1px below the sticky bar after a language switch in CI run 52898715270.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Measure the destination after layout and reserve focus clearance
- **Status**: review
- **Files**: `apps/preview/src/client/components/workspace-jump.component.tsx`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: Preserve keyboard focus, reduced motion and URL state while accounting for the mobile header.
- acceptance:
  - "Run `bun test apps/preview/tests/design.spec.ts` with real Chromium at phone and desktop sizes."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `8d96827670c6`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/design.spec.ts` with real Chromium at phone and desktop sizes.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":261462,"agent":"gpt-6.3-astra","at":"2026-12-31T04:21:49.119Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-ef6f2094-all/focus-inset","wallMs":1505462}
