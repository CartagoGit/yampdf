---
id: x-1f8b24b5
title: "Reject malformed TypeScript repeat callback documents before worker dispatch"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T09:04:11.777Z
---

# x-1f8b24b5 — Reject malformed TypeScript repeat callback documents before worker dispatch

## goal

Keep invalid callback outputs within the typed repeat diagnostic contract, preserving the failing row index.

## why

December 31 audit Y05. Primitive callback results reach the worker as spread objects and cyclic or BigInt results throw raw serialization errors.

## non-goals

- Do not change callback cancellation, worker protocols or accepted document options.

## slices

- global_gate: none

### S1 — Validate and snapshot repeat callback documents
- **Status**: review
- **DependsOn**: [f-2e452354]
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/repeat-validation.spec.ts`
- **Gate**: type
- **Decisions**: Treat invalid returned documents as INVALID_INPUT and thrown callbacks as CANCELLED. Never echo serialization errors or document content.
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts product/yampdf/bindings/ts/test/async-repeat.spec.ts` with malformed callback results, early termination, no worker launch and successful ordered snapshots."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`."
- shipped-in: `4697bda18cf8`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts product/yampdf/bindings/ts/test/async-repeat.spec.ts` with malformed callback results, early termination, no worker launch and successful ordered snapshots.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":144150,"agent":"gpt-6.3-astra","at":"2026-12-31T09:04:16.548Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1f8b24b5-all/repeat-diagnostics","wallMs":144150}
