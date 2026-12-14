---
id: c-039fd8d8
title: "Reconcile the verified YamPdf 0.26.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T19:07:32.504Z
---

# c-039fd8d8 — Reconcile the verified YamPdf 0.26.0 Git release

## goal

Include the validated main promotion in develop and record the exact Git tag, component versions and release provenance.

## why

The exact v0.26.0 Git promotion records the Benchmarks and Downloads releases. Develop needs the released Git ancestry and ledger before the next release can be prepared.

## non-goals

- Creating or moving tags within the reconciliation unit.
- Changing component versions, lifecycle stage or registry publication receipts.

## slices

- global_gate: none

### S1 — Follow the certified main promotion and record the Git receipt
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Verify the v0.26.0 project tag and both app tags against the validated main promotion. Include the exact promoted commit in the owned unit and record the Git release with Release Engine while preserving the separately measured registry evidence.
- acceptance:
  - "`git merge-base --is-ancestor 4f4f18a094a4cd5186dc30f0c1799ba53feed18a HEAD` proves the unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=4f4f18a094a4cd5186dc30f0c1799ba53feed18a --tag=v0.26.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte."
  - "`bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger."
- shipped-in: `b2e45a12d31b`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `git merge-base --is-ancestor 4f4f18a094a4cd5186dc30f0c1799ba53feed18a HEAD` proves the unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=4f4f18a094a4cd5186dc30f0c1799ba53feed18a --tag=v0.26.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte.
- `bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":185000,"agent":"gpt-6-luna","at":"2026-12-14T19:07:37.431Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-039fd8d8-all-G2/reconcile-0-26-0-git","wallMs":185000}
