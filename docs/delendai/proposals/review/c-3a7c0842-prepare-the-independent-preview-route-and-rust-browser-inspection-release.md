---
id: c-3a7c0842
title: "Prepare the independent Preview route and Rust browser inspection release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:43:35.320Z
---

# c-3a7c0842 — Prepare the independent Preview route and Rust browser inspection release

## goal

Ship a numeric alpha minor with unchanged SDK receipts.

## why

Ship the browser editor independently of SDK samples and inspect local PDFs using the Rust adapter.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: review
- **DependsOn**: [c-a6ac5e3e, c-b23f099e, c-a3488dcf, x-d7a659ae, x-1885165a, f-9ec4effc, f-0b044d36, c-659e9656]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `fc6a0a12b016`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":70000,"agent":"gpt-6.3-astra","at":"2026-12-30T11:43:43.043Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-3a7c0842-all/prepare-inspection","wallMs":70000}
