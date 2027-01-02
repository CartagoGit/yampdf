---
id: c-adb85d40
title: "Record the certified merge comparison and native SDK release on the exact promoted commit"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:20:33.238Z
shipped-in:
  - "0e3b2fb3ed5e"
---

# c-adb85d40 — Record the certified merge comparison and native SDK release on the exact promoted commit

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
- **DependsOn**: [c-2811d9c7, c-808f27b1]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.74.0.md`
- **Gate**: type
- **Decisions**: Verify annotated tag objects, public notes and an identical merge tree. Use the Release Engine twice and compare the resulting ledger.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `0e3b2fb3ed5e`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 0e3b2fb3ed5e, validate exit 0 and tests 59/59 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed on the updated full review unit and at the exact shipped commit 0e3b2fb3ed5e. Retained record-1/record-2 hashes both match that shipped… — 59/59 Release Engine specs passed. Independently verified exact shipped ledger blob, both retained record hashes, nine annotated tags at ae081eb0d875ddfac81c93986b75ebad5c60d9f4, nine public GitHub releases, and validate: PASS.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":341000,"agent":"gpt-6.3-astra","at":"2026-12-31T03:20:42.017Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-adb85d40-all/record-0740","wallMs":341000}
