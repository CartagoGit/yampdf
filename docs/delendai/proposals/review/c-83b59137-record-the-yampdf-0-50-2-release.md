---
id: c-83b59137
title: "Record the YamPdf 0.50.2 release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T12:03:52.611Z
---

# c-83b59137 — Record the YamPdf 0.50.2 release

## goal

Import the certified main promotion and record the project and Downloads Git releases in the release ledger.

## why

The ledger must follow the tagged promotion and preserve the independent published versions of unchanged components.

## non-goals

- Publishing to a package registry, deploying Pages, or changing the lifecycle.

## slices

- global_gate: none

### S1 — Record the certified project and Downloads tags
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.50.2.md`
- **Gate**: none
- **Decisions**: Preserve all existing public registry receipts and inherited component versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=c16c134bdd5e9822282848f78cc4b66c66c112c5 --tag=v0.50.2` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.50.2` to validate the ledger and the canonical release."
- shipped-in: `756cdc5a8bbf`
- ledger: {"activeMs":305049,"agent":"gpt-6.2-sol","at":"2026-12-28T12:06:43.049Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-83b59137-S1/record-the-yampdf-0-50-2-release","wallMs":305049}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=c16c134bdd5e9822282848f78cc4b66c66c112c5 --tag=v0.50.2` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.50.2` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T12:04:00.818Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-83b59137-all/work"}
