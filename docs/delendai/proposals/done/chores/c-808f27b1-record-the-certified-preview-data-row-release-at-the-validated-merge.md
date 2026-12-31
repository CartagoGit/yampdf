---
id: c-808f27b1
title: "Record the certified Preview data row release at the validated merge"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T02:28:08.997Z
shipped-in:
  - "47b65227837e"
---

# c-808f27b1 — Record the certified Preview data row release at the validated merge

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
- **DependsOn**: [c-da5f2c4b, c-588d0208, x-acf26173, x-7c48d7e0]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.73.0.md`
- **Gate**: type
- **Decisions**: Verify annotated tag objects, public notes and an identical merge tree. Use the Release Engine twice and compare the resulting ledger.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `47b65227837e`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 47b65227837e, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed; next checkpoint matched public release URL, ledger SHA pairs, revision and all annotated tags — Independent checkpoint verification passed.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":181706,"agent":"gpt-6.3-astra","at":"2026-12-31T02:28:14.841Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-808f27b1-all/record-0730","wallMs":181706}
