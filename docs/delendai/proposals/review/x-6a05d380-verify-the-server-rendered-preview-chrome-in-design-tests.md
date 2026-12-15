---
id: x-6a05d380
title: "Verify the server-rendered Preview chrome in design tests"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T01:19:09.272Z
---

# x-6a05d380 — Verify the server-rendered Preview chrome in design tests

## goal

Certify the language and theme selectors and localized owner footer after Preview moved initial chrome to shared server rendering.

## why

The design suite still searches the pre-render HTML template for controls provided by the shared PreviewChrome component.

## non-goals

- Change Preview header, selectors, or footer behavior.

## slices

- global_gate: none

### S1 — Certify the rendered preference controls and footer
- **Status**: review
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "In apps/preview/tests/design.spec.ts verify the initially rendered locale and theme options and the localized footer wiring."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `107edfe7d08f`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- In apps/preview/tests/design.spec.ts verify the initially rendered locale and theme options and the localized footer wiring.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":455780,"agent":"gpt-6-luna","at":"2026-12-15T01:19:27.857Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-6a05d380-all-G2/work","wallMs":455780}
