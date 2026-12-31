---
id: x-6a17ba2a
title: "Anchor the mobile navigation footer inside the drawer"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:17:24.920Z
shipped-in:
  - "47fc531d6b55275ef384a2efb4bbd8d27b5739a2"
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
- **Status**: done
- **Files**: `libs/app-shell/_workspace-navigation.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run the mobile drawer case in `bun test apps/docs/tests/site-shell.spec.ts` with Chromium at 366 by 887 and a shorter viewport on Docs and Pages Preview."
- shipped-in: `47fc531d6b55`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 47fc531d6b55, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Typecheck and validate passed on the same application tree. (2) Chromium mobile drawer test passed for Docs and Preview, including 366x887, short-screen internal scrolling, bottom anchoring and no horizontal overflow. All 3… — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on 57664d890. Retained local test results. No public mutation.

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run the mobile drawer case in `bun test apps/docs/tests/site-shell.spec.ts` with Chromium at 366 by 887 and a shorter viewport on Docs and Pages Preview.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":506000,"agent":"gpt-6.2-sol","at":"2026-12-30T22:17:31.283Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-6a17ba2a-all/mobile-drawer-footer","wallMs":506000}
