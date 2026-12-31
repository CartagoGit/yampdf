---
id: c-da5f2c4b
title: "Record the certified browser tools and live downloads release at the validated merge"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T00:55:58.324Z
shipped-in:
  - "7cce8e7dac48"
---

# c-da5f2c4b — Record the certified browser tools and live downloads release at the validated merge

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
- **DependsOn**: [c-4b49811a, c-b47815bc]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.72.0.md`
- **Gate**: type
- **Decisions**: Verify annotated tag objects, public notes and an identical merge tree. Use the Release Engine twice and compare the resulting ledger.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `7cce8e7dac48`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 7cce8e7dac48, validate exit 0 and tests 59/59 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed on the updated full review unit and at the exact shipped commit 7cce8e7dac48. Retained record-1/record-2 hashes both match that shipped… — 59/59 Release Engine specs passed. Independently verified exact shipped ledger blob, both retained record hashes, six annotated tags at 361f776d93f6d520f7b122ac1d8d3f812ad4e0ff, six public GitHub releases, and validate: PASS.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":233177,"agent":"gpt-6.3-astra","at":"2026-12-31T00:56:04.803Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-da5f2c4b-all/record-0720","wallMs":233177}
