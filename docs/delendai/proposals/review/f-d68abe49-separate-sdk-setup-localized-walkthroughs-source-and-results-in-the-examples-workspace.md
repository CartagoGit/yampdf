---
id: f-d68abe49
title: "Separate SDK setup, localized walkthroughs, source and results in the examples workspace"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:30:59.991Z
---

# f-d68abe49 — Separate SDK setup, localized walkthroughs, source and results in the examples workspace

## goal

Use a balanced desktop two-by-two layout with installation and explanation above source and output, preserving reading order on phones.

## why

Installation instructions occupy the generated source panel and changing examples does not explain what the reader should do or see.

## non-goals

- Never imply a language ran when only an offline reference is available.

## slices

- global_gate: none

### S1 — Bind a responsive walkthrough to the selected SDK example
- **Status**: review
- **Files**: `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/i18n/site.constant.ts`, `new:apps/docs/src/i18n/example-guide.constant.ts`, `new:apps/docs/tests/sdk-workspace.spec.ts`
- **Gate**: type
- **Decisions**: Share existing control and code surfaces. Keep four locales and keyboard navigation. Provide concrete guidance for each operation and adapt guidance to the selected example and SDK.
- acceptance:
  - "Run `bun test apps/docs/tests/sdk-workspace.spec.ts` and check desktop and mobile layouts."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `98a2576a89d0`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/sdk-workspace.spec.ts` and check desktop and mobile layouts.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":478579,"agent":"gpt-6.3-astra","at":"2026-12-31T03:31:08.106Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-d68abe49-all/sdk-walkthrough","wallMs":478579}
