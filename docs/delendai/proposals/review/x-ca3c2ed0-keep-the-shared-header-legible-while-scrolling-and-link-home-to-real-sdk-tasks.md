---
id: x-ca3c2ed0
title: "Keep the shared header legible while scrolling and link Home to real SDK tasks"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:56:05.089Z
---

# x-ca3c2ed0 — Keep the shared header legible while scrolling and link Home to real SDK tasks

## goal

Make the common header readable above moving content and show concrete SDK tasks on the localized Home page.

## why

A transparent bar lets copy underneath show through and the home page does not illustrate PDF operations.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Keep the shared header legible while scrolling and link Home to real SDK tasks
- **Status**: review
- **DependsOn**: [x-0c1a1034, f-1fa01d82]
- **Files**: `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/styles/_dashboard.scss`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `libs/app-shell/_chrome.scss`
- **Gate**: type
- **Decisions**: Use the existing generated SDK examples and shared theme surface tokens. Keep all five versioned destinations visible and preserve the document scroll model on small screens.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/site-shell.spec.ts` to verify deep links, sticky navigation and dashboard geometry."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `bbd1ce10823a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/site-shell.spec.ts` to verify deep links, sticky navigation and dashboard geometry.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":357768,"agent":"gpt-6.3-astra","at":"2026-12-30T16:56:15.232Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-ca3c2ed0-all/site-cover","wallMs":357768}
