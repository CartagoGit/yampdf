---
id: x-34064b7c
title: "Show native SDK activity and distinguish unavailable registry counts from stale samples"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:30:40.974Z
---

# x-34064b7c — Show native SDK activity and distinguish unavailable registry counts from stale samples

## goal

Expose the shared C and C++ download count beside registry coverage and make both native languages selectable.

## why

The overview currently omits native SDKs from language filters and describes missing public metrics as if the data were delayed.

## non-goals

- Never estimate counts or add archive downloads to registry totals.

## slices

- global_gate: none

### S1 — Show real counter coverage in the downloads overview
- **Status**: pending
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the verified GitHub release counter, keep its time and source visible, and filter by language without counting a shared archive twice.
- acceptance:
  - "Run `bun test --timeout 90000 apps/docs/tests/downloads.spec.ts` with shared C and C++ filter and unavailable metrics coverage."
  - "Run `bun run typecheck` and `bun run validate`."

## acceptance

- Run `bun test --timeout 90000 apps/docs/tests/downloads.spec.ts` with shared C and C++ filter and unavailable metrics coverage.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-31T07:30:51.139Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-34064b7c-all/download-coverage"}
