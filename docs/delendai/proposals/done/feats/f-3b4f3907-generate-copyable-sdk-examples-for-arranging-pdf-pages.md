---
id: f-3b4f3907
title: "Generate copyable SDK examples for arranging PDF pages"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T22:04:40.462Z
shipped-in:
  - "b3ab937848a5"
---

# f-3b4f3907 — Generate copyable SDK examples for arranging PDF pages

## goal

Let a user copy and run a real page arrangement example in each supported SDK from the Preview operation catalog.

## why

The native operation is available to TypeScript, JavaScript, Python and PHP. The operation catalog lists it but the existing SDK example panel has no source for it, so users must translate the neutral job into an SDK call by hand.

## non-goals

- Keep the Preview catalog as an example surface. A browser page arrangement tool with PDF uploads can build on the same core operation separately.

## slices

- global_gate: none

### S1 — Reuse the existing SDK example generator and copy control
- **Status**: done
- **Files**: `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Use one sample selection plan with two local PDF inputs and an explicit page rotation. Generate TypeScript, JavaScript, Python and PHP from the existing typed example sources and expose them only for the compiled server capabilities. Preserve the native refusal for tagged inputs by default. Write a usable output file through each SDK example and reuse the existing one-click copy panel and status feedback.
- acceptance:
  - "`bun test libs/capabilities/sdk-operation-examples.service.spec.ts` verifies generated source and selections for the supported SDKs and omission of browser local-HTTP and unimplemented language modes. `bun run test:worker` separately verifies ordered native output."
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` verifies that page arrangement examples are visible in Preview and copy the exact source to the clipboard."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `b3ab937848a5`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at b3ab937848a5, validate exit 0 and tests 66/66 claimed, no recorded run cited; acceptance 3/3: (1) sdk-operation-examples.service.spec.ts 4 passed 0 failed (165 expects); bun run test:worker WORKER PARITY PASS: TS 57 pass, Python 30 tests OK, PHP exit 0 (all… (2) 5 passed 0 failed (50 expects) exit 0 (3) typecheck exit 0; validate PASS exit 0 — All three criteria verified in the review worktree at today's develop head (including the delivered b3ab937848a5 state): SDK example generator emits the arrangement examples for TS/JS/Python/PHP with browser local-HTTP and unimplemented modes omitted (4/4), the Preview capabilities panel shows them and copies the exact source (5/5), full worker parity green (TS 57 / Python 30 / PHP) proving ordered native output, typecheck and validate clean. One test:worker attempt hit a foreign /proc environ EACCES from another agent's docker-spawned chrome and the immediate retry passed — environmental, not the slice
- review-attribution: gpt-6.2-sol from commit b3ab937848a5 names refs/heads/wip/create/gpt-6.2-sol/f-3b4f3907-all/scope-copyable-page-arrangement-examples (b3ab937848a51db3d5643b54b3e88106f904ddd8), opened by gpt-5.6-luna

## acceptance

- `bun test libs/capabilities/sdk-operation-examples.service.spec.ts` verifies generated source and selections for the supported SDKs and omission of browser local-HTTP and unimplemented language modes. `bun run test:worker` separately verifies ordered native output.
- `bun test apps/preview/tests/capabilities.spec.ts --bail` verifies that page arrangement examples are visible in Preview and copy the exact source to the clipboard.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T22:04:43.346Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3b4f3907-all/scope-copyable-page-arrangement-examples"}
