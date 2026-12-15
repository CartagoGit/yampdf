---
id: r-b953c72d
title: "Declare final rendering operations for each installed SDK"
kind: refactor
status: review
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:21:33.678Z
---

# r-b953c72d — Declare final rendering operations for each installed SDK

## goal

Use each binding's capability source to declare the neutral rendering operations its installed SDK can run in Preview, independently of copyable examples and projection callbacks.

## why

Preview currently infers installed execution from the example operation map and couples that permission to server projection. The existing packaged clients run three neutral operations. A binding can support a different subset and keep its PDF examples and projection transport independent.

## non-goals

- Add a new runtime or enable .NET in Preview.
- Change existing examples, projection permissions, installed-runtime eligibility, or neutral job limits.

## slices

- global_gate: none

### S1 — Compile and enforce per-SDK neutral rendering operations
- **Status**: review
- **Files**: `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/sdk-execution.model.ts`, `product/yampdf/bindings/capability.schema.json`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/php/capability.json`, `apps/preview/tests/sdk-execution.spec.ts`, `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: Declare a nonempty unique set of neutral render, repeat and renderBatch operations on each installed execution descriptor. Reuse the canonical execution contract and compiler validation, retaining the current binding public entrypoint verification. Author only the existing TS, JS, Python and PHP declarations. Distinguish the execution operation allowlist from the example operation map and the projection allowlist. Reject an unknown operation, missing coverage or unavailable capability when selecting execution. Keep the existing server-validated runtime restrictions for this slice.
- acceptance:
  - "Run `bun test apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/capabilities.spec.ts --bail` with the managed fixtures. Existing executable SDKs retain all supported operations. A modeled render-only target accepts render even if the example map lacks it and rejects repeat and renderBatch even if an example exists. Missing, empty, duplicate or unknown execution operation declarations fail validation, and no existing code-example or projection selection changes."
  - "Run `bun run typecheck` and `bun run validate`. The compiled catalog uses the descriptor operations to select installed execution, without introducing a second runtime allowlist."
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @5ba80fb
- ledger: {"activeMs":101781,"agent":"gpt-6.2-sol","at":"2026-12-15T20:33:30.781Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-b953c72d-S1/declare-final-rendering-operations-for-each","wallMs":101781}
- shipped-in: `9cf71524cfa4`

## acceptance

- Run `bun test apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/capabilities.spec.ts --bail` with the managed fixtures. Existing executable SDKs retain all supported operations. A modeled render-only target accepts render even if the example map lacks it and rejects repeat and renderBatch even if an example exists. Missing, empty, duplicate or unknown execution operation declarations fail validation, and no existing code-example or projection selection changes.
- Run `bun run typecheck` and `bun run validate`. The compiled catalog uses the descriptor operations to select installed execution, without introducing a second runtime allowlist.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:21:40.776Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/r-b953c72d-all/work"}
