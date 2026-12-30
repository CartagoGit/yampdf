---
id: x-e3878c08
title: "Start Pages Preview with a clean localized resume"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:17:12.224Z
---

# x-e3878c08 — Start Pages Preview with a clean localized resume

## goal

Show the correct localized starter resume with a clean badge state while preserving edits and draft restoration.

## why

The localized Pages studio opens its English starter source and may present a dirty indicator before the user edits anything.

## non-goals

- Translating the full template catalog or changing native Preview defaults.

## slices

- global_gate: none

### S1 — Load the localized Pages starter resume as a clean template
- **Status**: review
- **Files**: `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `new:apps/preview/src/browser/studio-template.model.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/docs/src/server/studio-pdf.service.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/studio-pdf.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts -t 'clean localized starter'` to verify the rendered draft, computed badge visibility and restoration of real edits in Chromium."
  - "Run `bun test apps/docs/tests/studio-pdf.spec.ts` to verify that localized gallery PDFs match their actual Pages source."
- shipped-in: `f543bbd70ed3`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts -t 'clean localized starter'` to verify the rendered draft, computed badge visibility and restoration of real edits in Chromium.
- Run `bun test apps/docs/tests/studio-pdf.spec.ts` to verify that localized gallery PDFs match their actual Pages source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":477170,"agent":"gpt-6.2-sol","at":"2026-12-30T19:17:20.085Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-e3878c08-all/localized-pages-resume","wallMs":1301170}
