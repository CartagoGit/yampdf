---
id: x-0878c5c9
title: "Verify visible startup output and the shared Preview header in browser CI"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:35:56.931Z
---

# x-0878c5c9 — Verify visible startup output and the shared Preview header in browser CI

## goal

Restore browser coverage for the mobile startup PDF and the current shared header design.

## why

The stacked mobile workspace places the painted PDF below the first screen, and the shared header intentionally has a scrolling scrim.

## non-goals

- No change to the editor or manifest tests.
- No weakening of visual or rendering assertions.

## slices

- global_gate: none

### S1 — Verify startup paint and the header scrim across browser widths
- **Status**: review
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/preview/tests/design.spec.ts` with the pinned offline engine and verify the startup scenario and desktop and mobile template studio."
- shipped-in: `ce3d940d606f`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test apps/preview/tests/design.spec.ts` with the pinned offline engine and verify the startup scenario and desktop and mobile template studio.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-30T17:36:02.363Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0878c5c9-all/work"}
