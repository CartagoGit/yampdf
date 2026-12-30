---
id: x-c904e1ab
title: "Slide the shared navigation indicator and compact the footer"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:10:45.099Z
---

# x-c904e1ab — Slide the shared navigation indicator and compact the footer

## goal

Keep the shared navigation and footer steady across workspace destinations.

## why

The active destination changes abruptly and the footer occupies excess height.

## non-goals

- Changing page content or routes

## slices

- global_gate: none

### S1 — Animate the active destination and compact the shared footer
- **Status**: review
- **Files**: `libs/app-shell/_workspace-navigation.scss`, `libs/app-shell/workspace-navigation.ui.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Verify desktop and mobile navigation using Chromium and run `bun run validate`."
- shipped-in: `352dd5e75af2`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Verify desktop and mobile navigation using Chromium and run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":320000,"agent":"gpt-6.2-astra","at":"2026-12-30T20:10:52.506Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-c904e1ab-all/compact-navigation","wallMs":320000}
