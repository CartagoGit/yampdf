---
id: x-fe33fb78
title: "Project certified public Go receipt into installation and documentation identity"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:44:00.852Z
shipped-in:
  - "784b50f31089329d603df7c53da53e5b6fccbd11"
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
- **Status**: done
- **Files**: `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Validate actual recorded Go receipt package and version, independent commit, canonical and nested tags, project tag, archive SHA and authenticated module sums, public source/provenance, cold/warm PDF and cleanup; carry verified publication identity and exact normal go get module@version and pkg.go.dev link. Invalid or missing receipt cannot be public. Reuse shared registry projection and existing tests; no new truth source.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts` with genuine receipt, malformed and unverified cases, exact command and URL and bilingual docs."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `784b50f31089`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 784b50f31089, validate exit 0 and tests 154/154 claimed, no recorded run cited; acceptance 2/2: (1) 154 tests passed including exact EN and ES public Go installation, module qualification, matching URL and command and rejection without independent public PDF … (2) Typecheck and validate passed, with no change in TypeScript sources since the typecheck. — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on 57664d890. Retained local test results. No public mutation.

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts` with genuine receipt, malformed and unverified cases, exact command and URL and bilingual docs.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":209243,"agent":"gpt-6.2-sol","at":"2026-12-21T00:44:06.859Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-fe33fb78-all/go-distribution-projection","wallMs":209243}
