---
id: x-c2ba89fd
title: "Validate TypeScript repeat modes and callback failures before transport"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T14:14:27.763Z
---

# x-c2ba89fd — Validate TypeScript repeat modes and callback failures before transport

## goal

Make the TypeScript and JavaScript repeat entrypoint reject ambiguous inputs consistently with Python and PHP and report callback failures as CANCELLED.

## why

Inspection and a local reproduction confirmed that the count branch could discard the callback of a mixed-mode object. Callbacks that throw null or undefined escaped the binding as a TypeError. Both can occur before any worker needs to be started.

## non-goals

- Change the worker repeat contract, large-output policy, or public renderJob result variants.
- Change successful synchronous count or asynchronous data-template behavior.

## slices

- global_gate: none

### S1 — Validate repeat input shape, exclusivity and callback error conversion
- **Status**: review
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `new:product/yampdf/bindings/ts/test/repeat-validation.spec.ts`
- **Gate**: none
- **Decisions**: Keep the existing two normal execution paths and stable binding error taxonomy. Encode exclusivity in TypeScript and enforce it for JavaScript callers before dispatch. Preserve a safe diagnostic with the failing item index even when inspecting or converting the thrown value also fails.
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts --bail` to prove malformed jobs, ambiguous modes and invalid counts return INVALID_INPUT without launching a worker, and null, undefined or throwing conversions return indexed CANCELLED without rendering."
  - "Run `bun run typecheck` and `bun run validate` to verify the mutually exclusive public input type without changing either successful operation path."
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/repeat-validation.spec.ts @f23f82c
- ledger: {"activeMs":185298,"agent":"gpt-6-luna","at":"2026-12-15T14:20:13.298Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-c2ba89fd-S1/validate-ts-repeat-modes","wallMs":185298}
- shipped-in: `4f12b8f06a15`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/repeat-validation.spec.ts @f23f82c

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts --bail` to prove malformed jobs, ambiguous modes and invalid counts return INVALID_INPUT without launching a worker, and null, undefined or throwing conversions return indexed CANCELLED without rendering.
- Run `bun run typecheck` and `bun run validate` to verify the mutually exclusive public input type without changing either successful operation path.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T14:14:33.299Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-c2ba89fd-all-G2/work"}
