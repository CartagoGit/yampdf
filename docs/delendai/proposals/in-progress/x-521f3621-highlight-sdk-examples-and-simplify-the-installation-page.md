---
id: x-521f3621
title: "Highlight SDK examples and simplify the installation page"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T09:31:07.809Z
---

# x-521f3621 — Highlight SDK examples and simplify the installation page

## goal

Use Preview syntax colors, compact secondary information and remove decorative bookmarks.

## why

Plain SDK text is hard to scan and release details overwhelm the primary installation task.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Reuse SDK highlighting across the site and disclose release details on demand
- **Status**: pending
- **DependsOn**: [x-75cf6a5d]
- **Files**: `apps/docs/src/styles/base.scss`, `apps/docs/src/styles/_dashboard.scss`, `libs/app-shell/_chrome.scss`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/preview/src/client/highlight.ui.ts`
- **Gate**: type
- **Decisions**: Preserve raw clipboard text and accessible no-script details.
- acceptance:
  - "Run `bun test apps/docs/tests/distribution.spec.ts` and verify desktop and phone navigation in all apps."

## acceptance

- Run `bun test apps/docs/tests/distribution.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T09:31:15.800Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-521f3621-all/readable-sdk"}
