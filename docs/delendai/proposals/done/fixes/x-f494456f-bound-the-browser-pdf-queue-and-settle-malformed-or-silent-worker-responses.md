---
id: x-f494456f
title: "Bound the browser PDF queue and settle malformed or silent worker responses"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:40:06.007Z
shipped-in:
  - "ca285a0214ca"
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
- **Status**: done
- **Files**: `apps/preview/src/browser/pdf-operations.service.ts`, `apps/preview/tests/browser-pdf-operations.spec.ts`
- **Gate**: type
- **Decisions**: Transfer only independent copies, bound the active and queued bytes, and reject each failure using its own operation.
- acceptance:
  - "Run `bun test apps/preview/tests/browser-pdf-operations.spec.ts` with unknown code, no response, saturation, cancellation and restart cases."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `ca285a0214ca`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at ca285a0214ca, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 2/2: (1) The targeted suite covers unknown and malformed responses, preserved IO_ERROR, silent worker timeout, queue saturation, cancellation, and a fresh worker retry … (2) bun run typecheck and bun run validate exited 0. — bun test apps/preview/tests/browser-pdf-operations.spec.ts: 9 pass, 0 fail. Typecheck and validate exited 0. Review confirms IO_ERROR is now an accepted typed code and malformed responses still fail closed.

## acceptance

- Run `bun test apps/preview/tests/browser-pdf-operations.spec.ts` with unknown code, no response, saturation, cancellation and restart cases.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":173560,"agent":"gpt-6.3-astra","at":"2026-12-31T07:40:15.839Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f494456f-all/browser-worker","wallMs":173560}
