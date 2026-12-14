---
id: f-d153f671
title: "share accessible dropdown and locale control primitives"
kind: feat
status: ready
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:45:57.301Z
---

# f-d153f671 — share accessible dropdown and locale control primitives

## goal

Provide reusable dropdown option types and safe icon/locale helpers for Preview-compatible controls without changing app-shell or Docs layouts.

## why

Preview currently owns custom dropdown behavior and asset validation in app-local code, preventing shared selectable controls from using the same safe policy.

## non-goals

- No Docs layout changes
- No Preview shell component changes
- No icon asset generation

## slices

- global_gate: none

### S1 — shared control models and safe helpers
- **Status**: pending
- **Files**: `new:libs/app-shell/dropdown.model.ts`, `new:libs/app-shell/locale.model.ts`, `apps/preview/src/client/dropdown.ui.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test libs/app-shell/tests/controls.spec.ts` and `bun run validate` prove safe icon paths, locale normalization and Preview dropdown compatibility."

## acceptance

- `bun test libs/app-shell/tests/controls.spec.ts` and `bun run validate` prove safe icon paths, locale normalization and Preview dropdown compatibility.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T22:46:03.293Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-d153f671-all-G2/shared-dropdown-locale-controls"}
