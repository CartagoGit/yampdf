---
id: c-05b18cbe
title: "Reconcile the validated SDK gallery and Preview app releases with main"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:38:48.331Z
---

# c-05b18cbe — Reconcile the validated SDK gallery and Preview app releases with main

## goal

Keep the release identity and individual component versions linked to the exact validated main commit.

## why

Pages must receive a reconciled ledger matching the source and GitHub Releases after promotion.

## non-goals

- Do not manufacture registry receipts, change package versions or publish directly.

## slices

- global_gate: none

### S1 — Follow the promoted commit and verify all tagged release notes
- **Status**: review
- **DependsOn**: [c-e1a6e291]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.75.0.md`
- **Gate**: type
- **Decisions**: Verify annotated tag objects, public notes and an identical merge tree. Use the Release Engine twice and compare the resulting ledger.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `a460e37ae916`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":144240,"agent":"gpt-6.3-astra","at":"2026-12-31T04:38:52.596Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-05b18cbe-all/record-0750","wallMs":144240}
