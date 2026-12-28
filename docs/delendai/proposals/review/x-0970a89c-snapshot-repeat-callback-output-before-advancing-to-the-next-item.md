---
id: x-0970a89c
title: "Snapshot repeat callback output before advancing to the next item"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:37:38.267Z
---

# x-0970a89c — Snapshot repeat callback output before advancing to the next item

## goal

Render distinct ordered repeat rows when Python or JavaScript callbacks reuse and change a render object or nested options.

## why

Both bindings retain the callback results until the batch is assembled. With a reused object each row currently sends the last result, including mutated nested stylesheet values. Captured local worker jobs confirm it in both SDKs.

## non-goals

- Changing count mode, the neutral schema, worker transport, or Preview projection execution.

## slices

- global_gate: none

### S1 — Snapshot ordered Python and TypeScript callback results
- **Status**: pending
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_errors.py`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/async-repeat.spec.ts`
- **Gate**: type
- **Decisions**: Take each row snapshot before advancing to the next item. Keep nested neutral render fields and existing callback failure behavior.
- acceptance:
  - "Run `python3 product/yampdf/bindings/python/tests/test_errors.py` and `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts product/yampdf/bindings/ts/test/repeat-validation.spec.ts` with captured-worker regression cases asserting distinct ordered rows and nested stylesheet values."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/async-repeat.spec.ts,product/yampdf/bindings/ts/test/repeat-validation.spec.ts @47a883d
- shipped-in: `b00857471460`
- ledger: {"activeMs":81269,"agent":"gpt-6.2-sol","at":"2026-12-28T22:42:52.269Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-0970a89c-S1/snapshot-repeat-callback-output-before-advancing","wallMs":81269}

## acceptance

- Run `python3 product/yampdf/bindings/python/tests/test_errors.py` and `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts product/yampdf/bindings/ts/test/repeat-validation.spec.ts` with captured-worker regression cases asserting distinct ordered rows and nested stylesheet values.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:37:47.339Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0970a89c-all/repeat-callback-snapshot"}
