---
id: x-3a731da8
title: "Keep the TypeScript caller responsive during data-driven repeat"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T08:27:42.797Z
---

# x-3a731da8 — Keep the TypeScript caller responsive during data-driven repeat

## goal

The existing Promise-returning repeat(data, template) keeps the Node or Bun caller responsive while the native worker assembles the ordered PDF.

## why

Host callbacks are awaited sequentially today, but the final synchronous renderBatch blocks timers and other callers even though the public repeat variant returns a Promise.

## non-goals

- Keep the synchronous count repeat, renderBatch and other existing SDK entry points, the worker protocol, and local process ownership.
- Keep callback evaluation on the caller and preserve callback order.

## slices

- global_gate: none

### S1 — Reuse the worker framing with a bounded asynchronous exchange
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `new:product/yampdf/bindings/ts/test/async-repeat.spec.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`
- **Gate**: e2e
- **Decisions**: Share command resolution, the wire representation and frame parsing. Use an owned on-demand child with output and time limits. Await each template in input order, then await the asynchronous renderBatch exchange.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --bail` proves timers continue during a benign delayed worker response, callbacks arrive in order, and timeout returns a stable diagnostic."
  - "`bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves pinned Node 18 ESM and CommonJS package loading, callback order, and responsive data-driven repeat with existing synchronous entry points."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @81bed00
- ledger: {"activeMs":82396,"agent":"gpt-6.2-sol","at":"2026-12-11T09:49:07.396Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3a731da8-S1/keep-data-repeat-nonblocking","wallMs":82396}
- shipped-in: `e60af478b7a3`

## acceptance

- `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --bail` proves timers continue during a benign delayed worker response, callbacks arrive in order, and timeout returns a stable diagnostic.
- `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves pinned Node 18 ESM and CommonJS package loading, callback order, and responsive data-driven repeat with existing synchronous entry points.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T08:27:45.817Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3a731da8-all/keep-data-repeat-nonblocking"}
