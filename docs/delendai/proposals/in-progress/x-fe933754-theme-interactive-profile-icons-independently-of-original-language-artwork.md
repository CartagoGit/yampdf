---
id: x-fe933754
title: "Theme interactive profile icons independently of original language artwork"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:09:11.448Z
---

# x-fe933754 — Theme interactive profile icons independently of original language artwork

## goal

Use the shared active icon token for keyboard and mouse interaction while keeping language images in their original colours.

## why

Preview CI on c8b7add6b failed the active-token contract after removing the last monochrome logo masks. Profile links still use an unrelated accent token on hover.

## non-goals

- No tint, mask or theme overrides for language logos.

## slices

- global_gate: none

### S1 — Scope the active icon token to profile links and assert both states
- **Status**: pending
- **Files**: `libs/app-shell/_chrome.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: Scope checks to the actual profile link and cover hover plus keyboard focus. Keep the existing focus ring.
- acceptance:
  - "Run `bun test apps/preview/tests/design.spec.ts --timeout 60000` against the pinned browser. Run `bun run validate` and `bun run typecheck`."

## acceptance

- Run `bun test apps/preview/tests/design.spec.ts --timeout 60000` against the pinned browser. Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T19:09:17.307Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-fe933754-all/active-icons"}
