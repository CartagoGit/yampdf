---
id: x-60e9522e
title: "Preserve Preview form settings when changing editor tabs"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T19:31:24.966Z
---

# x-60e9522e — Preserve Preview form settings when changing editor tabs

## goal

Keep page dimensions, live rendering and repetition settings when opening Styles and switching the shipping label from CSS to SCSS.

## why

The real browser replay resets the 150 mm custom height to 50 mm on the tab change, then renders the shipping label in four pages. Fixed JSX values are reapplied by Preact although the live form is managed by the Studio controller.

## non-goals

- Changing Sass compilation, pagination rules, or the shipping template layout.

## slices

- global_gate: none

### S1 — Keep the tab render from replacing editable form values
- **Status**: review
- **Files**: `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Use mount-only form defaults for inputs owned by the Studio controller. Keep native events and the existing CSS, SCSS and page geometry paths.
- acceptance:
  - "Run `bun test apps/preview/tests/browser.spec.ts -t shipping-label` to render the built-in shipping label in CSS, open the real Styles tab, select SCSS with the combobox and confirm one page with identical 100 by 150 mm geometry."
  - "Run `bun run typecheck` and `bun run validate`. Check editable repetition and live preview settings across an Options to Styles transition."
- shipped-in: `28d0c26ffce8`
- ledger: {"activeMs":386746,"agent":"gpt-6.2-sol","at":"2026-12-28T19:42:04.746Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-60e9522e-S1/preserve-preview-form-settings-when-changing","wallMs":386746}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @238224c

## acceptance

- Run `bun test apps/preview/tests/browser.spec.ts -t shipping-label` to render the built-in shipping label in CSS, open the real Styles tab, select SCSS with the combobox and confirm one page with identical 100 by 150 mm geometry.
- Run `bun run typecheck` and `bun run validate`. Check editable repetition and live preview settings across an Options to Styles transition.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T19:31:31.011Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-60e9522e-all/preview-tabs-preserve-form"}
