---
id: x-f494456f
title: "Bound the browser PDF queue and settle malformed or silent worker responses"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:40:06.007Z
---

# x-f494456f — Bound the browser PDF queue and settle malformed or silent worker responses

## goal

Ensure every accepted operation settles after a worker fault and bound pending copies for browser PDF operations.

## why

December 31 audit N01 and N02 reproduced an active repeat and queued merge hanging on IO_ERROR. Queue admission also had no global bound.

## non-goals

- Keep the worker lazy, local, and reusable. Never detach user-owned input buffers.

## slices

- global_gate: none

### S1 — Recover on malformed messages and timeouts with bounded admission
- **Status**: pending
- **Files**: `apps/preview/src/browser/pdf-operations.service.ts`, `apps/preview/tests/browser-pdf-operations.spec.ts`
- **Gate**: type
- **Decisions**: Transfer only independent copies, bound the active and queued bytes, and reject each failure using its own operation.
- acceptance:
  - "Run `bun test apps/preview/tests/browser-pdf-operations.spec.ts` with unknown code, no response, saturation, cancellation and restart cases."
  - "Run `bun run typecheck` and `bun run validate`."

## acceptance

- Run `bun test apps/preview/tests/browser-pdf-operations.spec.ts` with unknown code, no response, saturation, cancellation and restart cases.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-31T07:40:15.839Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-f494456f-all/browser-worker"}
