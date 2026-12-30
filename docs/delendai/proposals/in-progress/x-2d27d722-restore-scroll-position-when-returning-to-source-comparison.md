---
id: x-2d27d722
title: "Restore scroll position when returning to source comparison"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:41:18.967Z
---

# x-2d27d722 — Restore scroll position when returning to source comparison

## goal

Return users to the same comparison position after focusing a single project file and identify file-specific focus buttons by name.

## why

Expanding a source pane can clamp its scroll coordinates, and identical accessible names hide the file each button focuses.

## non-goals

- Changing the source layout, contents, or clipboard behavior.

## slices

- global_gate: none

### S1 — Restore comparison offsets and identify file actions
- **Status**: pending
- **Files**: `libs/app-shell/code-focus.ui.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts` to verify localized accessible names, stable focus and both scroll axes in Chromium at narrow and wide viewport widths."

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts` to verify localized accessible names, stable focus and both scroll axes in Chromium at narrow and wide viewport widths.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-30T20:41:24.933Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-2d27d722-all/source-comparison-position"}
