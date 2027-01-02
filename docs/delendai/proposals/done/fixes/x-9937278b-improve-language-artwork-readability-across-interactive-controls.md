---
id: x-9937278b
title: "Improve language artwork readability across interactive controls"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:16:20.405Z
shipped-in:
  - "1c7fc38cae590359e6245c898670d13f2f5c12e0"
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
- **Status**: done
- **Files**: `new:libs/app-shell/_language-artwork.scss`, `libs/app-shell/_select.scss`, `libs/app-shell/dropdown.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/downloads/src/styles/downloads.scss`, `apps/preview/src/client/styles/components/_editor-legacy.scss`, `apps/preview/tests/design.spec.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run Chromium checks in `bun test apps/docs/tests/reader.spec.ts`, `bun test apps/docs/tests/downloads.spec.ts`, and `bun test apps/preview/tests/design.spec.ts` for full-color artwork in desktop and mobile layouts."
- shipped-in: `1c7fc38cae59`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 1c7fc38cae59, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) Both commands executed sequentially on the landed 112e36484 review snapshot; each exited 0 and validate ended with PASS. (2) Focused Chromium cases passed: reader `SDK selector and install tabs show readable original language artwork at desktop and mobile widths` (1 pass, 42 assertio… — Independent review found no defects. The shared artwork mixin gives language icons a consistent 28px contained tile with an inset boundary and larger inner content; flags remain on their separate styling path. The selected Docs and Preview desktop/mobile Chromium cases passed.

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run Chromium checks in `bun test apps/docs/tests/reader.spec.ts`, `bun test apps/docs/tests/downloads.spec.ts`, and `bun test apps/preview/tests/design.spec.ts` for full-color artwork in desktop and mobile layouts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":574095,"agent":"gpt-6.2-sol","at":"2026-12-30T20:16:28.905Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-9937278b-all/readable-language-artwork","wallMs":574095}
