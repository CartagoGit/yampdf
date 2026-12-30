---
id: f-eb65c9d8
title: "Inspect JSON evidence in an accessible shared Pages dialog"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:04:29.369Z
---

# f-eb65c9d8 — Inspect JSON evidence in an accessible shared Pages dialog

## goal

Let readers inspect, copy and download the formatted benchmark summary and evidence manifest without leaving the public page.

## why

Benchmark summaries and evidence manifests currently download raw JSON instead of offering a readable in-page view.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Inspect JSON evidence in an accessible shared Pages dialog
- **Status**: review
- **DependsOn**: [x-ca3c2ed0]
- **Files**: `new:libs/app-shell/json-panel.ui.ts`, `new:libs/app-shell/_json-panel.scss`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `new:apps/docs/tests/json-panel.spec.ts`
- **Gate**: type
- **Decisions**: Keep normal same-origin links for SSR. Delegate activation only for benchmark metadata links. Keep other JSON downloads unchanged. Reuse the existing highlighter and theme palette.
- acceptance:
  - "Run `bun test apps/docs/tests/json-panel.spec.ts` to verify local data, same-origin links, keyboard controls, themes and recovery on failed requests."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `5a0c35a50639`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/json-panel.spec.ts` to verify local data, same-origin links, keyboard controls, themes and recovery on failed requests.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":342000,"agent":"gpt-6.3-astra","at":"2026-12-30T17:04:36.133Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-eb65c9d8-all/json-panel","wallMs":342000}
