---
id: x-758e8ad8
title: "Center desktop preferences and move mobile navigation into a drawer"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T09:41:12.339Z
---

# x-758e8ad8 — Center desktop preferences and move mobile navigation into a drawer

## goal

Use a keyboard accessible sliding drawer with site preferences and footer on mobile and icon-only footer links.

## why

The desktop labels displace controls and the mobile header consumes too much space.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Reuse shell nodes inside a responsive modal drawer
- **Status**: review
- **DependsOn**: [x-93dd01d6]
- **Files**: `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/src/styles/_navigation.scss`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/app-versions.spec.ts`
- **Gate**: type
- **Decisions**: Retain navigation without JavaScript, restore focus and respect reduced motion.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop and phone navigation in all apps."
- shipped-in: `83dd4e4d49e1`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":224642,"agent":"gpt-6.3-astra","at":"2026-12-30T09:41:18.369Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-758e8ad8-all/mobile-navigation","wallMs":224642}
