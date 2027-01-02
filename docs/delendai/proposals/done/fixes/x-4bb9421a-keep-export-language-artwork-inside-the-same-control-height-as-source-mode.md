---
id: x-4bb9421a
title: "Keep export language artwork inside the same control height as source mode"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T23:13:07.457Z
shipped-in:
  - "aadd4042268db9586ceb7904dab0e9767a5a9a34"
---

# x-4bb9421a — Keep export language artwork inside the same control height as source mode

## goal

Align paired export controls across Preview and Pages while preserving recognizable original SDK icons and accessible targets.

## why

A full size language tile added its height to the button padding. The taller trigger displaced the language field label above the label for the neighbouring mode.

## non-goals

- Do not reduce the icons in menus, package cards or content outside the triggers.

## slices

- global_gate: none

### S1 — Constrain language tiles to the available trigger height and compare the real export toolbar
- **Status**: done
- **DependsOn**: [x-9937278b, x-e8eb69f8]
- **Files**: `libs/app-shell/_select.scss`, `apps/preview/src/client/styles/components/_summary.scss`, `apps/preview/tests/design.spec.ts`, `apps/docs/tests/playground.spec.ts`, `new:apps/preview/tests/export-controls.helper.ts`
- **Gate**: type
- **Decisions**: Use existing size tokens and check all enabled languages in CLI and static Preview. Keep options at original dimensions.
- acceptance:
  - "Run `bun test apps/preview/tests/design.spec.ts apps/docs/tests/playground.spec.ts -t 'export controls|stylesheet menu fits'` and verify paired controls."
  - "Run `bun run validate` successfully."
- shipped-in: `90ce4bc66059`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at aadd4042268d, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Focused export and stylesheet tests passed 5 cases across desktop and mobile widths. (2) bun run validate passed with 24 tests and 631 expectations in the supplied gate. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ui-peer/logs/x-4bb9421a.log and validated db923be67

## acceptance

- Run `bun test apps/preview/tests/design.spec.ts apps/docs/tests/playground.spec.ts -t 'export controls|stylesheet menu fits'` and verify paired controls.
- Run `bun run validate` successfully.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":583542,"agent":"gpt-6.3-astra","at":"2026-12-30T23:13:19.043Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-4bb9421a-all/export-icons","wallMs":583542}
