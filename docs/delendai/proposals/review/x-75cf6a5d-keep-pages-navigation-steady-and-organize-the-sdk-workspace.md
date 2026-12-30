---
id: x-75cf6a5d
title: "Keep Pages navigation steady and organize the SDK workspace"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T09:23:47.380Z
---

# x-75cf6a5d — Keep Pages navigation steady and organize the SDK workspace

## goal

Keep the shell visually stable between routes and clearly separate installation from use.

## why

Reloading the header and footer animation on each navigation causes a flash. Installer commands and examples blend together.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Stabilize the shell and group installation steps
- **Status**: review
- **DependsOn**: [x-22e12aab]
- **Files**: `apps/docs/src/styles/base.scss`, `new:apps/docs/src/styles/_navigation.scss`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/src/components/install-guides.component.tsx`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Use native document transitions with a motion-safe fallback and keep link behavior intact.
- acceptance:
  - "Run `bun test apps/docs/tests/distribution.spec.ts` and verify desktop and phone navigation in all apps."
- shipped-in: `641791d5b19f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/distribution.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":304425,"agent":"gpt-6.3-astra","at":"2026-12-30T09:23:56.575Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-75cf6a5d-all/pages-motion","wallMs":304425}
