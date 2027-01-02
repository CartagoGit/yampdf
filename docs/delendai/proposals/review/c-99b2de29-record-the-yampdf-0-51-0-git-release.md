---
id: c-99b2de29
title: "Record the YamPdf 0.51.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:22:40.116Z
---

# c-99b2de29 — Record the YamPdf 0.51.0 Git release

## goal

Import the certified main promotion and record the exact pre-alpha project release in the develop ledger.

## why

PR 96 merged the certified candidate and the annotated v0.51.0 tag points to its main merge. No independent SDK or app version changed. Pair the recorded ledger with the tagged Docs source and preserve existing public registry receipts.

## non-goals

- Publishing to a package registry, deploying Pages, or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Record the certified project tag and rehydrate develop
- **Status**: review
- **DependsOn**: [c-83b59137]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.51.0.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge in the owned slice. Verify the existing registry receipts and independent component versions are byte-identical across the Git-only release record.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=d0028818bf7e16f94eac61f2e192e09f3a7fe780 --tag=v0.51.0` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.51.0` to validate the ledger and the canonical release."
- shipped-in: `50071f53d7ff`
- ledger: {"activeMs":319976,"agent":"gpt-6.2-sol","at":"2026-12-28T13:26:09.976Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-99b2de29-S1/record-the-yampdf-0-51-0-git-release","wallMs":319976}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=d0028818bf7e16f94eac61f2e192e09f3a7fe780 --tag=v0.51.0` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.51.0` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T13:22:46.224Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-99b2de29-all/record-v0-51-0"}
