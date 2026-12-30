---
id: c-ce1d7732
title: "Refresh application release notes after the profile icon and download fixes"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:14:27.883Z
---

# c-ce1d7732 — Refresh application release notes after the profile icon and download fixes

## goal

Recompute all application notes from the final source and verify the existing 0.70.0 alpha plan without changing registry receipts.

## why

The original source omitted the final compact menu, profile token and per-package measured counts fixes.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Refresh application release notes after the profile icon and download fixes
- **Status**: review
- **DependsOn**: [c-b623fb53, x-347a2329, x-fe933754, x-4d3690df]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `7a26d9bd625f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":88000,"agent":"gpt-6.3-astra","at":"2026-12-30T19:14:33.331Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-ce1d7732-all/release-artwork","wallMs":88000}
