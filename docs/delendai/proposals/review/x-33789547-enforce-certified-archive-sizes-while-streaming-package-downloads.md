---
id: x-33789547
title: "Enforce certified archive sizes while streaming package downloads"
kind: fix
status: review
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T23:16:56.830Z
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
- **Status**: review
- **Files**: `tools/scripts/package/github-packages.script.ts`, `tools/scripts/package/github-packages.spec.ts`, `tools/scripts/package/maven-publication.service.ts`, `new:tools/scripts/package/certified-download.service.ts`
- **Gate**: type
- **Decisions**: Validate the byte limit before allocation, stop reading on overflow, and stage only fully verified bytes. Keep verification without retention for Maven.
- acceptance:
  - "Run `bun test tools/scripts/package/github-packages.spec.ts tools/scripts/package/maven-publication.spec.ts` with oversized, short, corrupt, missing and matching responses plus cancellation."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`."
- shipped-in: `6ae571793cde`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/package/github-packages.spec.ts tools/scripts/package/maven-publication.spec.ts` with oversized, short, corrupt, missing and matching responses plus cancellation.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":249165,"agent":"gpt-6.3-astra","at":"2027-01-01T23:17:02.835Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-33789547-all/archive-budget","wallMs":1220165}
