---
id: x-7a48417b
title: "Use compact language labels in SDK sample selectors"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:44:33.046Z
shipped-in:
  - "d1f6f44e76aa"
---

# x-7a48417b — Use compact language labels in SDK sample selectors

## goal

Show language names in SDK sample controls and result provenance without repeating the example role.

## why

Some SDK capability titles include the English phrase SDK example, which leaks into localized selectors and repeats SDK in provenance.

## non-goals

- Changing SDK package contents, release versions, execution capabilities, or supported operations.

## slices

- global_gate: none

### S1 — Use compact language names across SDK samples
- **Status**: done
- **Files**: `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts` to verify compact SDK selector names, original icons across supported locales, and exact provenance."
  - "Run the SDK sample cases in `bun test apps/preview/tests/browser.spec.ts` to verify compact names and unchanged runtime roles in the operation and PDF merge sample selectors."
- shipped-in: `d1f6f44e76aa`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at d1f6f44e76aa, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 3/3: (1) Both commands passed on the G100 review checkout (validate: PASS); shared batch gate receipt. (2) Full file passed: 16 tests, 507 expect calls. Includes compact-label/artwork test and verified result fragments/source/local handoff test. (3) Both focused Chromium cases passed: operation/deep link case 1 test, 4 expects; merge-dialog PDF inputs case 1 test, 33 expects. — The existing G100 typecheck/validate receipt and the full Docs playground spec plus focused Preview cases cover all acceptance criteria.

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts` to verify compact SDK selector names, original icons across supported locales, and exact provenance.
- Run the SDK sample cases in `bun test apps/preview/tests/browser.spec.ts` to verify compact names and unchanged runtime roles in the operation and PDF merge sample selectors.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":198469,"agent":"gpt-6.2-sol","at":"2026-12-30T19:44:41.531Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-7a48417b-all/compact-sdk-labels","wallMs":1764469}
