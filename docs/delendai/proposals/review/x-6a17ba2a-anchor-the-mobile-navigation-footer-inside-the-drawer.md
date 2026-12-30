---
id: x-6a17ba2a
title: "Anchor the mobile navigation footer inside the drawer"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:17:24.920Z
---

# x-6a17ba2a — Anchor the mobile navigation footer inside the drawer

## goal

Keep the mobile drawer footer at the bottom when space allows, with independent scrolling at short heights.

## why

The general page footer style overrides the drawer footer auto margin, leaving empty space below it.

## non-goals

- Changing drawer navigation, footer content or desktop footer layout.

## slices

- global_gate: none

### S1 — Keep the drawer footer at the bottom and scroll within its panel
- **Status**: review
- **Files**: `libs/app-shell/_workspace-navigation.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run the mobile drawer case in `bun test apps/docs/tests/site-shell.spec.ts` with Chromium at 366 by 887 and a shorter viewport on Docs and Pages Preview."
- shipped-in: `47fc531d6b55`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run the mobile drawer case in `bun test apps/docs/tests/site-shell.spec.ts` with Chromium at 366 by 887 and a shorter viewport on Docs and Pages Preview.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":506000,"agent":"gpt-6.2-sol","at":"2026-12-30T22:17:31.283Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-6a17ba2a-all/mobile-drawer-footer","wallMs":506000}
