---
id: c-ead77237
title: "Record the certified native and studio release and trigger its Pages build"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:51:11.315Z
---

# c-ead77237 — Record the certified native and studio release and trigger its Pages build

## goal

Record actual annotated application tags at the certified main merge for the public Pages build.

## why

The dashboard needs the exact released source and a verified distribution ledger.

## non-goals

- No manual SDK uploads or lifecycle changes.

## slices

- global_gate: none

### S1 — Record the tagged main revision and verify application release notes
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.63.0.md`
- **Gate**: type
- **Decisions**: Read the tagged commit twice through the engine and check retained SDK receipts before enabling Pages.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `f98c001565f2`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":217251,"agent":"gpt-6.3-astra","at":"2026-12-30T00:51:19.763Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-ead77237-all/record-native-and-studio-release","wallMs":217251}
