---
id: x-33789547
title: "Enforce certified archive sizes while streaming package downloads"
kind: fix
status: done
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T23:16:56.830Z
shipped-in:
  - "3f952529b97817178568c7b6c777e87152edede4"
---

# x-33789547 — Enforce certified archive sizes while streaming package downloads

## goal

Bound staging memory to the certified primary archive size and verify SHA-256 incrementally across Java, Ruby and .NET.

## why

December 31 audit Y07. The mirror staging job reads an entire untrusted response before checking its length.

## non-goals

- No publication, credential, external registry or mirror endpoint changes.

## slices

- global_gate: none

### S1 — Share exact receipt verification between primary and staging downloads
- **Status**: done
- **Files**: `tools/scripts/package/github-packages.script.ts`, `tools/scripts/package/github-packages.spec.ts`, `tools/scripts/package/maven-publication.service.ts`, `new:tools/scripts/package/certified-download.service.ts`
- **Gate**: type
- **Decisions**: Validate the byte limit before allocation, stop reading on overflow, and stage only fully verified bytes. Keep verification without retention for Maven.
- acceptance:
  - "Run `bun test tools/scripts/package/github-packages.spec.ts tools/scripts/package/maven-publication.spec.ts` with oversized, short, corrupt, missing and matching responses plus cancellation."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`."
- shipped-in: `6ae571793cde`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3f952529b978, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 2/2: (1) archive tests passed 17/17 including matching, oversized, short, corrupt, missing, chunked cancellation and Maven public verification; archive-budget typecheck… (2) git diff --check passed and 601 expect calls passed across package tests; bun run typecheck, bun run validate and archive-budget gate all exited 0. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: bun15-signing.log, archive-budget-types.log, archive-budget-gate.log

## acceptance

- Run `bun test tools/scripts/package/github-packages.spec.ts tools/scripts/package/maven-publication.spec.ts` with oversized, short, corrupt, missing and matching responses plus cancellation.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":249165,"agent":"gpt-6.3-astra","at":"2027-01-01T23:17:02.835Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-33789547-all/archive-budget","wallMs":1220165}
