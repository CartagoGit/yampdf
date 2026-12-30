---
id: c-a6ac5e3e
title: "Prepare shared app navigation and benchmark comparisons"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T08:33:31.318Z
---

# c-a6ac5e3e — Prepare shared app navigation and benchmark comparisons

## goal

Ship a numeric alpha minor with exact app versions and unchanged SDK receipts.

## why

Release the shared navigation, responsive layouts, paired metric selector and aligned numeric workload table together.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: review
- **DependsOn**: [x-1c02b638, x-9122978c, f-95e9b05d]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `98e10cdc5996`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":120598,"agent":"gpt-6.3-astra","at":"2026-12-30T08:33:40.202Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-a6ac5e3e-all/prepare-pages-navigation","wallMs":120598}
