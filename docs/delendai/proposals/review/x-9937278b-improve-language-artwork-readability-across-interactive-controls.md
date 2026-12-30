---
id: x-9937278b
title: "Improve language artwork readability across interactive controls"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:16:20.405Z
---

# x-9937278b — Improve language artwork readability across interactive controls

## goal

Make original language artwork legible in Docs and CLI Preview selectors, menus, and install tabs.

## why

The small icon content box and inconsistent backing make original logos difficult to recognize.

## non-goals

- Changing labels, replacing artwork, or restyling unrelated controls.

## slices

- global_gate: none

### S1 — Size and back language artwork consistently
- **Status**: review
- **Files**: `new:libs/app-shell/_language-artwork.scss`, `libs/app-shell/_select.scss`, `libs/app-shell/dropdown.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/downloads/src/styles/downloads.scss`, `apps/preview/src/client/styles/components/_editor-legacy.scss`, `apps/preview/tests/design.spec.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run Chromium checks in `bun test apps/docs/tests/reader.spec.ts`, `bun test apps/docs/tests/downloads.spec.ts`, and `bun test apps/preview/tests/design.spec.ts` for full-color artwork in desktop and mobile layouts."
- shipped-in: `1c7fc38cae59`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run Chromium checks in `bun test apps/docs/tests/reader.spec.ts`, `bun test apps/docs/tests/downloads.spec.ts`, and `bun test apps/preview/tests/design.spec.ts` for full-color artwork in desktop and mobile layouts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":574095,"agent":"gpt-6.2-sol","at":"2026-12-30T20:16:28.905Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-9937278b-all/readable-language-artwork","wallMs":574095}
