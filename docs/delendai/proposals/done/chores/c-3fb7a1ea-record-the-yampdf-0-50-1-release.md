---
id: c-3fb7a1ea
title: "Record the YamPdf 0.50.1 release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T11:07:19.168Z
shipped-in:
  - "35d03f986030"
---

# c-3fb7a1ea — Record the YamPdf 0.50.1 release

## goal

Import the certified main promotion and record the exact project and Downloads Git releases in the release ledger.

## why

The ledger must follow the tagged promotion and preserve the independent published versions of unchanged components.

## non-goals

- Publishing to a package registry, deploying Pages, or changing the lifecycle.

## slices

- global_gate: none

### S1 — Record the certified project and Downloads tags
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.50.1.md`
- **Gate**: none
- **Decisions**: Preserve all existing public registry receipts and inherited component versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=ee5b21af20fd2a38301fbace69c60bbab2d8231a --tag=v0.50.1` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.50.1` to validate the ledger and the canonical release."
- shipped-in: `35d03f986030`
- ledger: {"activeMs":294214,"agent":"gpt-6.2-sol","at":"2026-12-28T11:10:20.214Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-3fb7a1ea-S1/record-the-yampdf-0-50-1-release","wallMs":294214}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 35d03f986030, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Exact v0.50.1 recorder replayed twice from historical 01270a3fc checkout; both SHA-256 values 69d59d89 equal shipped 35d03f986030 ledger bytes, with prior publ… (2) bun run validate and typecheck passed in complete review unit; gh release view v0.50.1 succeeds and annotated tag peels to ee5b21af; release engine tests 418/4… — Exact historical ledger and canonical public Git release verified; no publication.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=ee5b21af20fd2a38301fbace69c60bbab2d8231a --tag=v0.50.1` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.50.1` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T11:07:26.360Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-3fb7a1ea-all/work"}
