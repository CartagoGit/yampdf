---
id: c-6b6ffb9a
title: "Record the YamPdf 0.55.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T20:38:00.037Z
shipped-in:
  - "399dae606c4b"
---

# c-6b6ffb9a — Record the YamPdf 0.55.0 Git release

## goal

Rehydrate develop with the exact certified main merge and record the 0.55.0 Git release in the shared ledger.

## why

PR 101 promoted the exact certified candidate and the annotated project release is available. The release ledger is the source for Docs and the public distribution gate.

## non-goals

- Recording unverified registry publications, changing lifecycle stage, or deploying Pages.

## slices

- global_gate: none

### S1 — Record the certified tag and rehydrate develop
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.55.0.md`
- **Gate**: none
- **Decisions**: Preserve all published versions and receipt bytes while recording the independent Preview and Benchmarks Git releases.
- acceptance:
  - "Run mechanically generated release recording twice at 0e20d6926cc7166170828bc75b01f6b4b8a74139 and verify the resulting ledger bytes match. Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.55.0 --revision=0e20d6926cc7166170828bc75b01f6b4b8a74139`."
  - "Run `bun run validate` and `gh release view v0.55.0`."
- shipped-in: `399dae606c4b`
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T20:42:08.102Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-6b6ffb9a-S1/record-the-yampdf-0-55-0-git-release"}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 399dae606c4b, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Retained record-first and record-second logs show two release recorder runs; record-first-state.json SHA a950c861 matches delivered 399dae606c4b:releases/state… (2) bun run validate passed and gh release view v0.55.0 succeeds; annotated tag peels to 0e20d692; baseline tests 34/34 passed. — Exact historical ledger snapshot and public release verified without publication.

## acceptance

- Run mechanically generated release recording twice at 0e20d6926cc7166170828bc75b01f6b4b8a74139 and verify the resulting ledger bytes match. Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.55.0 --revision=0e20d6926cc7166170828bc75b01f6b4b8a74139`.
- Run `bun run validate` and `gh release view v0.55.0`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T20:38:05.951Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-6b6ffb9a-all/record-0550-git-release"}
