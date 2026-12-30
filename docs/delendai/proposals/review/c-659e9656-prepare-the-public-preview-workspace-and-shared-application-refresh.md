---
id: c-659e9656
title: "Prepare the public Preview workspace and shared application refresh"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T10:40:52.309Z
---

# c-659e9656 — Prepare the public Preview workspace and shared application refresh

## goal

Ship a numeric alpha minor with unchanged SDK receipts.

## why

Open the interactive browser editor directly and ship a compact consistent footer with motion and readable code.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: review
- **DependsOn**: [c-a6ac5e3e, c-b23f099e, c-a3488dcf, x-d7a659ae, x-1885165a]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `e512e9bd5e7a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":55000,"agent":"gpt-6.3-astra","at":"2026-12-30T10:40:59.750Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-659e9656-all/prepare-studio","wallMs":55000}
