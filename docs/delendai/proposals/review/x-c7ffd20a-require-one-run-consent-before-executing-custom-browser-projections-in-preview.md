---
id: x-c7ffd20a
title: "Require one-run consent before executing custom browser projections in Preview"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:58:43.314Z
---

# x-c7ffd20a — Require one-run consent before executing custom browser projections in Preview

## goal

Keep bundled data callbacks automatic and prevent drafts from running arbitrary imported callback text.

## why

December 31 audit Y04 identified a gap between server callback consent and browser projections.

## non-goals

- Do not change non-executable C jobs or grant new runtime capabilities.

## slices

- global_gate: none

### S1 — Check the exact bundled source and require explicit consent for all other browser callbacks
- **Status**: review
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Only the exact bundled callbacks can run in automatic drafts. Check runtime and source again at final execution and consume consent once.
- acceptance:
  - "Exercise browser and server consent in apps/preview/tests/browser.spec.ts including custom callbacks and automatic drafts."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `10261f1b9fee`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Exercise browser and server consent in apps/preview/tests/browser.spec.ts including custom callbacks and automatic drafts.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":176846,"agent":"gpt-6.3-astra","at":"2026-12-31T07:58:48.931Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-c7ffd20a-all/projection-opt-in","wallMs":176846}
