---
id: x-e3878c08
title: "Start Pages Preview with a clean localized resume"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:17:12.224Z
shipped-in:
  - "f543bbd70ed3f4047a932dc1e83d8b4a027e3143"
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
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `new:apps/preview/src/browser/studio-template.model.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/docs/src/server/studio-pdf.service.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/studio-pdf.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts -t 'clean localized starter'` to verify the rendered draft, computed badge visibility and restoration of real edits in Chromium."
  - "Run `bun test apps/docs/tests/studio-pdf.spec.ts` to verify that localized gallery PDFs match their actual Pages source."
- shipped-in: `f543bbd70ed3`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at f543bbd70ed3, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 3/3: (1) Typecheck and validate passed in g12 with no code changes through 5c3dc6c17. (2) Focused clean localized starter test passed with three assertions in Chromium for initial edit state and switching back to a real edit. (3) studio-pdf test passed with six gallery records, one-page Spanish resume, three-page presentation and selection-bound SHA, edit invalidation and corrupt asset … — Review of shipped changes and current code at 5c3dc6c17, release-0.77.0/g13-tests.log and g13-starter.log. Validation and typecheck at a7dd9b73b, no source changes since (only review records).

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts -t 'clean localized starter'` to verify the rendered draft, computed badge visibility and restoration of real edits in Chromium.
- Run `bun test apps/docs/tests/studio-pdf.spec.ts` to verify that localized gallery PDFs match their actual Pages source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":477170,"agent":"gpt-6.2-sol","at":"2026-12-30T19:17:20.085Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-e3878c08-all/localized-pages-resume","wallMs":1301170}
