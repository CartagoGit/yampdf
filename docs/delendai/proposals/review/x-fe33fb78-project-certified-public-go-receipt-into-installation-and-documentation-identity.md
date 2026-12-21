---
id: x-fe33fb78
title: "Project certified public Go receipt into installation and documentation identity"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:44:00.852Z
---

# x-fe33fb78 — Project certified public Go receipt into installation and documentation identity

## goal

Show the exact public Go version and normal installation only when its admitted receipt authenticates the public module and successful PDF proof.

## why

Hosted docs run 50702073600 fails after Go recording because the published boolean falls through to ledger version while verifiedPublishedVersion has no Go predicate or install command.

## non-goals

- No registry writes, version changes, weaker docs assertions or duplicate publication ledger.

## slices

- global_gate: none

### S1 — Admit exact Go receipt in shared distribution projection
- **Status**: review
- **Files**: `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Validate actual recorded Go receipt package and version, independent commit, canonical and nested tags, project tag, archive SHA and authenticated module sums, public source/provenance, cold/warm PDF and cleanup; carry verified publication identity and exact normal go get module@version and pkg.go.dev link. Invalid or missing receipt cannot be public. Reuse shared registry projection and existing tests; no new truth source.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts` with genuine receipt, malformed and unverified cases, exact command and URL and bilingual docs."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `784b50f31089`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts` with genuine receipt, malformed and unverified cases, exact command and URL and bilingual docs.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":209243,"agent":"gpt-6.2-sol","at":"2026-12-21T00:44:06.859Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-fe33fb78-all/go-distribution-projection","wallMs":209243}
