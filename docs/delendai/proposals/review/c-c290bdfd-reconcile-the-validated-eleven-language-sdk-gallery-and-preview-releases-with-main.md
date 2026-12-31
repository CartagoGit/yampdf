---
id: c-c290bdfd
title: "Reconcile the validated eleven-language SDK gallery and Preview releases with main"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T05:13:33.717Z
---

# c-c290bdfd — Reconcile the validated eleven-language SDK gallery and Preview releases with main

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
- **DependsOn**: [c-008a763f]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.76.0.md`
- **Gate**: type
- **Decisions**: Verify annotated tag objects, public notes and an identical merge tree. Use the Release Engine twice and compare the resulting ledger.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `30b1b3d8d242`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":149742,"agent":"gpt-6.3-astra","at":"2026-12-31T05:13:38.014Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-c290bdfd-all/record-0760","wallMs":149742}
