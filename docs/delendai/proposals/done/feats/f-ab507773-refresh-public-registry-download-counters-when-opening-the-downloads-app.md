---
id: f-ab507773
title: "Refresh public registry download counters when opening the downloads app"
kind: feat
status: done
type: proposal
track: downloads
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:35:22.698Z
shipped-in:
  - "f994d4d57057"
---

# f-ab507773 — Refresh public registry download counters when opening the downloads app

## goal

Display real recent counts on first visit from public cross-origin registry endpoints while preserving verified snapshot data wherever live series are unavailable.

## why

A static release snapshot can lag public statistics. Partial coverage is not zero downloads and totals across incompatible periods cannot be combined.

## non-goals

- Do not use credentials or a proxy, synthesize daily series from cumulative counters or infer downloads from installs.

## slices

- global_gate: none

### S1 — Share browser-safe collection and retain verified rows from non-CORS providers
- **Status**: done
- **Files**: `apps/downloads/src/client/downloads.ui.tsx`, `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/downloads.service.ts`, `new:libs/package-downloads/live-downloads.service.ts`, `new:libs/package-downloads/tests/live-downloads.spec.ts`, `libs/package-downloads/downloads-query.service.ts`
- **Gate**: type
- **Decisions**: Share the collector with CLI, keep valid fallback counts with original dates, bound all network calls and exclude credentials, referrers and arbitrary hosts.
- acceptance:
  - "Run `bun test libs/package-downloads/tests` with partial responses, unavailable sources and stale data."
  - "Run `bun run validate` after the browser and CLI tests."
- shipped-in: `f994d4d57057`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at f994d4d57057, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 2/2: (1) `bun test libs/package-downloads/tests` passes 45/45 across five files. It covers partial responses, unavailable sources, stale observations, bounded fetches, … (2) `bun run validate` passes in the review worktree after the package-downloads suite. — Both requested checks pass against the shipped commit f994d4d57057; targeted tests exercise the failure and stale-data cases stated in acceptance.

## acceptance

- Run `bun test libs/package-downloads/tests` with partial responses, unavailable sources and stale data.
- Run `bun run validate` after the browser and CLI tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":881191,"agent":"gpt-6.3-astra","at":"2026-12-30T23:35:26.589Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-ab507773-all/live-downloads","wallMs":881191}
