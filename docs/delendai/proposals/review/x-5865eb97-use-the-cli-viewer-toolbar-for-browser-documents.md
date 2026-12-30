---
id: x-5865eb97
title: "Use the CLI viewer toolbar for browser documents"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T13:06:16.420Z
---

# x-5865eb97 — Use the CLI viewer toolbar for browser documents

## goal

Use the shared viewer zoom, fit, reset and fullscreen controls on Pages.

## why

The static stylesheet hides the CLI toolbar while editing.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Restore shared viewer controls
- **Status**: review
- **DependsOn**: [x-48f6691f]
- **Files**: `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/reader.spec.ts`
- **Gate**: type
- **Decisions**: Share commands across PDF and browser documents and preserve separate zoom state.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/reader.spec.ts` and check zoom and fit across local PDF transitions."
- shipped-in: `07f3e0db8ba0`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/reader.spec.ts` and check zoom and fit across local PDF transitions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":382348,"agent":"gpt-6.3-astra","at":"2026-12-30T13:06:28.005Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5865eb97-all/preview-zoom","wallMs":382348}
