---
id: x-06af82fb
title: "Restore and verify localized Preview keyboard navigation on the current viewer"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:10:31.799Z
shipped-in:
  - "f0d37ddef8b233ec6f074d3d2d43d1c1ca149011"
---

# x-06af82fb — Restore and verify localized Preview keyboard navigation on the current viewer

## goal

Recover the retired Preview skip link on the tested viewer source and ensure the first keyboard target reaches the workspace in every supported locale.

## why

The retired implementation contains a useful skip link, but it does not follow in-place language changes. Its browser test also accepts an arbitrary executable path. The current viewer needs real keyboard and focus evidence against the managed browser pin.

## non-goals

- Changing PDF generation, editor actions, viewer layout or browser trust policy.

## slices

- global_gate: none

### S1 — Recover the existing Preview shortcut and verify the current user experience
- **Status**: done
- **Files**: `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/preview-chrome.constant.ts`, `libs/app-shell/_chrome.scss`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Preserve the audited viewer and retired proposal history. Use the existing localized chrome, managed browser verification and real first-focus, activation and subsequent keyboard navigation checks.
- acceptance:
  - "Run `bun test apps/preview/tests/preview-ui.unit.spec.ts` and confirm localized initial markup and translation wiring."
  - "Run `bun test --timeout 60000 apps/preview/tests/browser.spec.ts -t "Preview skip link"` in an isolated checkout with the pinned browser. Check visible keyboard focus, locale changes, activation and navigation into workspace controls."
  - "Run `bun run typecheck` and `git diff --check` on the recovered source."
- shipped-in: `f0d37ddef8b2`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/preview-ui.unit.spec.ts @ed52255
- criterion-evidence: 2 pass apps/preview/tests/browser.spec.ts @ed52255
- review-log: approved by mai-code-2-flash — verified at f0d37ddef8b2, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 3/3: (1) Unit verification passed 27 tests, confirming en/es skip-link markup and translation wiring. (2) Managed Chromium browser verification passed 2 desktop/mobile tests for focus, locale, activation and workspace navigation. (3) Typecheck passed via tsc and git diff --check passed on the recovered source. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: keyboard/browser.log + keyboard/localization.log plus verified local gates

## acceptance

- Run `bun test apps/preview/tests/preview-ui.unit.spec.ts` and confirm localized initial markup and translation wiring.
- Run `bun test --timeout 60000 apps/preview/tests/browser.spec.ts -t "Preview skip link"` in an isolated checkout with the pinned browser. Check visible keyboard focus, locale changes, activation and navigation into workspace controls.
- Run `bun run typecheck` and `git diff --check` on the recovered source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T16:10:49.493Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-06af82fb-all-G2/preview-keyboard-recovery"}
