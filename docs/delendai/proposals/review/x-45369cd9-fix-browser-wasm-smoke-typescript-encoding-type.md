---
id: x-45369cd9
title: "Fix browser WASM smoke TypeScript encoding type"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:54:40.606Z
---

# x-45369cd9 — Fix browser WASM smoke TypeScript encoding type

## goal

Keep the browser smoke helper type-safe by enforcing UTF-8 decoding after child-process options are spread.

## why

The delivered browser WASM smoke introduced a TypeScript error because encoding can be overwritten by the spread options.

## non-goals

- Change browser smoke behavior
- Change the WASM adapter or its dependencies

## slices

- global_gate: none

### S1 — Preserve UTF-8 typing in child output helper
- **Status**: review
- **Files**: `tools/scripts/wasm/browser-inspect.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` passes"
  - "`bun run validate` passes"
  - "`bun tools/scripts/wasm/browser-inspect.script.ts` inspects the one-page fixture"
- shipped-in: `ff80febde926`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun run typecheck` passes
- `bun run validate` passes
- `bun tools/scripts/wasm/browser-inspect.script.ts` inspects the one-page fixture

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-29T23:54:47.302Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-45369cd9-all-G2/work"}
- ledger: {"activeMs":705863,"agent":"gpt-6-luna","at":"2026-12-30T00:06:32.863Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-45369cd9-all-G3/work","wallMs":705863}
