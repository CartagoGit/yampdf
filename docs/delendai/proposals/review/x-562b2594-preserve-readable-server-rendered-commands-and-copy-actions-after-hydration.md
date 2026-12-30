---
id: x-562b2594
title: "Preserve readable server-rendered commands and copy actions after hydration"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:18:47.940Z
---

# x-562b2594 — Preserve readable server-rendered commands and copy actions after hydration

## goal

Keep long commands reachable before scripts load and bind copy actions to the hydrated benchmark command.

## why

Mobile commands overflow the viewport without scripts and hydration removes the copy action from a populated benchmark page.

## non-goals

- Preserve direct Preview exports and leave inline version labels alone.

## slices

- global_gate: none

### S1 — Preserve readable server-rendered commands and copy actions after hydration
- **Status**: review
- **DependsOn**: [f-2de7d190]
- **Files**: `libs/app-shell/_code-panel.scss`, `libs/app-shell/code-panel.ui.ts`, `libs/app-shell/json-panel.ui.ts`, `apps/docs/tests/code-panels.spec.ts`, `apps/docs/tests/json-panel.spec.ts`, `libs/app-shell/clipboard.ui.ts`
- **Gate**: type
- **Decisions**: Use CSS scroll containers before enhancement, defer binding until benchmark hydration and share the clipboard helper with JSON evidence.
- acceptance:
  - "Run `bun test apps/docs/tests/code-panels.spec.ts apps/docs/tests/json-panel.spec.ts` with pre-rendered markup and delayed benchmark hydration."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `6ecb9b524e28`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/code-panels.spec.ts apps/docs/tests/json-panel.spec.ts` with pre-rendered markup and delayed benchmark hydration.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":417082,"agent":"gpt-6.3-astra","at":"2026-12-30T17:18:52.918Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-562b2594-all/panel-recovery","wallMs":417082}
