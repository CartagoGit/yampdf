---
id: x-7a48417b
title: "Use compact language labels in SDK sample selectors"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:44:33.046Z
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
- **Status**: review
- **Files**: `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts` to verify compact SDK selector names, original icons across supported locales, and exact provenance."
  - "Run the SDK sample cases in `bun test apps/preview/tests/browser.spec.ts` to verify compact names and unchanged runtime roles in the operation and PDF merge sample selectors."
- shipped-in: `d1f6f44e76aa`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts` to verify compact SDK selector names, original icons across supported locales, and exact provenance.
- Run the SDK sample cases in `bun test apps/preview/tests/browser.spec.ts` to verify compact names and unchanged runtime roles in the operation and PDF merge sample selectors.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":198469,"agent":"gpt-6.2-sol","at":"2026-12-30T19:44:41.531Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-7a48417b-all/compact-sdk-labels","wallMs":1764469}
