---
id: f-e36e2112
title: "Run a broader catalog of PDF operations with every applicable SDK"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.6.1
createdAt: 2026-12-31T05:28:45.287Z
---

# f-e36e2112 — Run a broader catalog of PDF operations with every applicable SDK

## goal

Expose the native APIs for shipping labels, batches, repeats, imposition and file tools with the same verified results, setup and guidance as other languages.

## why

The gallery currently gives Rust, Ruby, C and C++ only three presentation designs even though those APIs implement more operations.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Generate native recipes from the shared job examples and verify the full offline matrix
- **Status**: review
- **DependsOn**: [f-4c30a14e, f-f544ee84, x-7f8512b0]
- **Files**: `apps/docs/src/data/playground-native.service.ts`, `apps/docs/src/data/playground-output.service.ts`, `apps/docs/src/i18n/example-guide.constant.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/tests/playground.spec.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-c-source.service.ts`, `tools/scripts/docs/playground-output.spec.ts`, `tools/scripts/docs/playground-output.script.ts`, `new:docs/delendai/evidence/sdk-operations-2026-12-31.md`
- **Gate**: type
- **Decisions**: Share neutral jobs and PDF files. Gate local handoffs on the actual Preview catalog and bound the manifest by the number of generated examples. Exercise generated examples offline.
- acceptance:
  - "Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox."
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/playground.spec.ts` and verify all native examples offline with the same revision, SDK and source."
- shipped-in: `896820f1285f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/playground.spec.ts` and verify all native examples offline with the same revision, SDK and source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":670752,"agent":"gpt-6.3-astra","at":"2026-12-31T05:28:50.159Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-e36e2112-all/sdk-operations","wallMs":670752}
