---
id: x-7c48d7e0
title: "Use the shared themed picker for Preview data rows"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T01:56:21.864Z
shipped-in:
  - "5ff82cdfa713"
---

# x-7c48d7e0 — Use the shared themed picker for Preview data rows

## goal

Make row selection match the other Preview controls in the CLI and Pages and keep row labels synchronized with the current document.

## why

A Chromium screenshot after choosing a bundled invoice exposed a small unstyled native select between the themed controls. The control must update after preset changes and typed edits.

## non-goals

- Do not change SDK behavior or render unbounded menus for large data arrays.

## slices

- global_gate: none

### S1 — Adopt the shared combobox for bounded row selection
- **Status**: done
- **DependsOn**: [x-acf26173]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/docs/tests/studio-data-variant.spec.ts`, `apps/preview/tests/data-variant-preview.browser.spec.ts`, `apps/preview/src/client/styles/components/_responsive.scss`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use the existing application dropdown and the one underlying state. Preserve the numeric jump for large collections and keep accessible labeling and status feedback.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-data-variant.spec.ts apps/preview/tests/data-variant-preview.browser.spec.ts` with the managed browser and select the second row in the themed menu."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `5ff82cdfa713`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5ff82cdfa713, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) 2/2 pass on pinned managed Chromium; docs test selects menu option 2 and verifies projection, print, and source export; preview trusted-row browser test passes. (2) bun run typecheck exit 0; bun run validate exit 0 with validate: PASS. — Independent G110 review: managed browser suite 2/2, typecheck 0, validate 0.

## acceptance

- Run `bun test apps/docs/tests/studio-data-variant.spec.ts apps/preview/tests/data-variant-preview.browser.spec.ts` with the managed browser and select the second row in the themed menu.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":360195,"agent":"gpt-6.3-astra","at":"2026-12-31T01:56:25.492Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-7c48d7e0-all/themed-rows","wallMs":360195}
