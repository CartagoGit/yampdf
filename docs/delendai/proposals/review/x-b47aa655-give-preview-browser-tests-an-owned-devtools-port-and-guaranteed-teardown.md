---
id: x-b47aa655
title: "Give Preview browser tests an owned DevTools port and guaranteed teardown"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T05:08:56.562Z
---

# x-b47aa655 — Give Preview browser tests an owned DevTools port and guaranteed teardown

## goal

Start each Preview test browser on its own OS-assigned DevTools port and release its process and profile even if the CDP target never becomes available.

## why

On the exact corrected v0.10.0 commit cba174df, GitHub push run 48717200842 spent 20 seconds waiting for the 1440px test's browser target, and the same Chrome process remained alive at suite teardown. Browser tests currently choose a port from a small random range without reserving it and return the cleanup handle only after connecting. Chrome can allocate an available port atomically and store it in the already private profile.

## non-goals

- Keep this slice scoped to test infrastructure and preserve the release gates and product artifacts.

## slices

- global_gate: none

### S1 — Share target discovery and clean up failed browser startup
- **Status**: pending
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `new:apps/preview/tests/devtools-target.helper.ts`
- **Gate**: e2e
- **Decisions**: Use Chrome's existing port-zero profile mechanism with one shared bounded target discovery helper. Give the primary browser harness ownership from spawn through teardown, and capture only bounded local startup diagnostics. Prove cleanup on timeout with a separate local redirect fixture.
- acceptance:
  - "`bun run test:preview` passes the existing browser, design, performance and server assertions, including both inline diagnostic widths and the Chrome startup timeout regression."
  - "`bunx tsc --noEmit` passes with the shared test helper."
- ledger: {"activeMs":194746,"agent":"gpt-6.2-sol","at":"2026-12-11T05:28:18.746Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-b47aa655-S1/preview-owned-devtools-startup","wallMs":1026746}
- shipped-in: `e0588b750e80`

## acceptance

- `bun run test:preview` passes the existing browser, design, performance and server assertions, including both inline diagnostic widths and the Chrome startup timeout regression.
- `bunx tsc --noEmit` passes with the shared test helper.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T05:09:07.690Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b47aa655-all/preview-owned-devtools-startup"}
