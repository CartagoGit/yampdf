---
id: c-f4dc0a37
title: "Record the application navigation release and activate its Pages handoff"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T08:54:13.163Z
---

# c-f4dc0a37 — Record the application navigation release and activate its Pages handoff

## goal

Record actual annotated component tags at the certified main merge for the public Pages build.

## why

The dashboard needs the exact released source and a verified distribution ledger.

## non-goals

- No SDK uploads or lifecycle changes.

## slices

- global_gate: none

### S1 — Record the tagged main revision and verify application release notes
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.65.0.md`
- **Gate**: type
- **Decisions**: Read the tagged commit twice through the engine and check retained SDK receipts before enabling Pages.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `8ffdf60d25fb`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":214000,"agent":"gpt-6.3-astra","at":"2026-12-30T08:54:18.855Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-f4dc0a37-all/record-navigation-release","wallMs":214000}
