---
id: c-d0e2acf2
title: "Restore original review and integration evidence from retired work"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:10:54.541Z
---

# c-d0e2acf2 — Restore original review and integration evidence from retired work

## goal

Preserve the two original peer verdicts, repair attribution of implementation stamps and recover the independent additional channel proposal.

## why

Two retired review heads contain approved verdicts absent from the shared branch. A separate retired fix attributes side commits to their integrating merge, preventing false pending reports.

## non-goals

- No fabricated verdicts, changes to package versions, publishing, or restoration of superseded contract or viewer code.

## slices

- global_gate: none

### S1 — Reconcile retained reviews using original Git ancestry
- **Status**: review
- **Files**: `new:docs/delendai/evidence/retired-work-059.md`
- **Gate**: type
- **Decisions**: Preserve the original reviewer commits and inspect current files and original source ancestry. Verify the stamp reporter in an isolated unit and document the independent comparison of superseded changes.
- acceptance:
  - "Run `bun test tools/scripts/governance/proposal-reconcile.spec.ts` with second-parent stamps. Verify the original reviews are ancestors and implementation stamps resolve to delivered commits."
  - "Run `bun run validate` and `git diff --check` before delivery."
- shipped-in: `cd0c8ae60d0f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/governance/proposal-reconcile.spec.ts` with second-parent stamps. Verify the original reviews are ancestors and implementation stamps resolve to delivered commits.
- Run `bun run validate` and `git diff --check` before delivery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":4130005,"agent":"gpt-6.3-astra","at":"2026-12-29T16:11:09.995Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-d0e2acf2-all-G3/recover-retired-evidence","wallMs":1384955000}
