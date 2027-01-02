---
id: c-05b18cbe
title: "Reconcile the validated SDK gallery and Preview app releases with main"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:38:48.331Z
shipped-in:
  - "a460e37ae916"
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
- **Status**: done
- **DependsOn**: [c-e1a6e291]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.75.0.md`
- **Gate**: type
- **Decisions**: Verify annotated tag objects, public notes and an identical merge tree. Use the Release Engine twice and compare the resulting ledger.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `a460e37ae916`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at a460e37ae916, validate exit 0 and tests 59/59 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed on the updated full review unit and at the exact shipped commit a460e37ae916. Retained record-1/record-2 hashes both match that shipped… — 59/59 Release Engine specs passed. Independently verified exact shipped ledger blob, both retained record hashes, five annotated tags at 5516d5c958fbc3528a29bef7abd8de96d86307c5, five public GitHub releases, and validate: PASS.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":144240,"agent":"gpt-6.3-astra","at":"2026-12-31T04:38:52.596Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-05b18cbe-all/record-0750","wallMs":144240}
