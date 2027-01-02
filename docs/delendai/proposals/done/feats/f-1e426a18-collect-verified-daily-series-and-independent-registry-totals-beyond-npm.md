---
id: f-1e426a18
title: "Collect verified daily series and independent registry totals beyond npm"
kind: feat
status: done
type: proposal
track: downloads
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:58:00.549Z
shipped-in:
  - "f724f75f5b3c7288e58d5364916ccb4b0adafbad"
---

# f-1e426a18 — Collect verified daily series and independent registry totals beyond npm

## goal

Expose the download timelines offered by public registries and distinguish them from cumulative counters for both CLI and Pages.

## why

The chart only receives npm daily measurements while the rest of the distributed packages lack provider coverage.

## non-goals

- No estimated daily values, no credentials or private registries.

## slices

- global_gate: none

### S1 — Collect verified daily series and independent registry totals beyond npm
- **Status**: done
- **Files**: `libs/package-downloads/downloads.service.ts`, `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `new:libs/package-downloads/registry-statistics.service.ts`, `new:libs/package-downloads/tests/registry-statistics.spec.ts`, `tools/scripts/package/downloads-collect.spec.ts`
- **Gate**: type
- **Decisions**: Bound public requests, preserve source identities, validate exact provenance and retain schema v1 compatibility. Keep missing days unknown.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/registry-statistics.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/downloads-collect.spec.ts`."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `64fddf0bc538`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f724f75f5b3c, validate exit 0 and tests 46/46 claimed, no recorded run cited; acceptance 2/2: (1) Registry daily and cumulative tests passed; exact provenance, identities, missing days, counter resets and stale isolation were verified. (2) bun run typecheck passed and bun run validate passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: downloads-peer/logs/shared.log plus verified local gates on e10a5da41

## acceptance

- Run `bun test libs/package-downloads/tests/registry-statistics.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/downloads-collect.spec.ts`.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":828217,"agent":"gpt-6.3-astra","at":"2026-12-30T16:58:09.041Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-1e426a18-all/registry-stats","wallMs":828217}
