---
id: x-58c0a533
title: "Carry the shared chrome fade across the desktop scroll boundaries"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:04:52.598Z
---

# x-58c0a533 — Carry the shared chrome fade across the desktop scroll boundaries

## goal

Let scrolling page content ease under the sticky header and footer instead of ending at an opaque rectangular cut.

## why

Desktop articles scroll inside a separate viewport. A gradient painted solely inside the stationary bars never covers that clipping edge.

## non-goals

- Keep the Preview workspace height, mobile drawer behavior, keyboard focus and document scrolling intact. Do not mask foreground navigation or version links.

## slices

- global_gate: none

### S1 — Blend the desktop scroll surface into both shared bars and verify real scrolling
- **Status**: review
- **Files**: `apps/docs/src/styles/_navigation.scss`, `libs/app-shell/_workspace-navigation.scss`, `apps/docs/tests/site-shell.spec.ts`, `libs/app-shell/_chrome.scss`
- **Gate**: type
- **Decisions**: Use CSS for the scroll surfaces and keep the interactive controls outside any fade. Measure endpoints and control hit targets in Chromium.
- acceptance:
  - "Run `bun run --cwd apps/docs test` for desktop scroll continuity, original article bounds, accessible navigation and the mobile drawer."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `45c26a5ff60c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run --cwd apps/docs test` for desktop scroll continuity, original article bounds, accessible navigation and the mobile drawer.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":518354,"agent":"gpt-6.3-astra","at":"2026-12-31T03:04:58.555Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-58c0a533-all/scroll-fade","wallMs":1375354}
