---
id: c-e6ddaec7
title: "Record verified npm 0.16.2 and Composer 0.14.0 publications"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:44:08.681Z
---

# c-e6ddaec7 — Record verified npm 0.16.2 and Composer 0.14.0 publications

## goal

Record exact public registry receipts for the certified YamPdf 0.39.0 release and durable ordinary consumer evidence.

## why

PR77 main75a28ef2 produced project0.39.0, TS0.16.2 and PHP0.14.0. OIDC npm run50680590308 succeeded. Packagist resolves PHP0.14.0 >=7.4, and ordinary public consumers for both registries passed cold/default A5, text, qpdf, worker/browser integrity, physically disconnected warm render and cleanup. The Git release is recorded by c-11d06467.

## non-goals

- No registry publication, dist-tag mutation, Git tag mutation or manual version edits.
- Preserve all historical receipts and qualification records.

## slices

- global_gate: none

### S1 — Record verified exact registry identities and consumer evidence
- **Status**: review
- **DependsOn**: [c-11d06467, c-d70eadb7, x-4e6e56f2]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-0.16.2-php-0.14.0-publication.md`
- **Gate**: type
- **Decisions**: Use existing exact npm recorder v0.39.0 ts/v0.16.2 run50680590308 attempt1 and Packagist recorder --live --tag=v0.39.0 --consumer-proof=FILE --record. Preserve prior immutable receipts and qualifications. Document separately the actual npm public default proof protocol and exact hash because npm recorder has no consumer-proof admission parameter; include PHP proof and exact witnessed registry metadata. No registry writes.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.39.0 ts/v0.16.2 50680590308 1` and `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.39.0 --consumer-proof=FILE --record` with actual proof; verify exact versions, main commit, prior history and independent consumer proofs."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts tools/scripts/release/engine/tests/record-packagist.spec.ts` and `bun run validate` and `git diff --check`; confirm registry projection and no write operations."
- shipped-in: `73fad1026a17`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.39.0 ts/v0.16.2 50680590308 1` and `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.39.0 --consumer-proof=FILE --record` with actual proof; verify exact versions, main commit, prior history and independent consumer proofs.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts tools/scripts/release/engine/tests/record-packagist.spec.ts` and `bun run validate` and `git diff --check`; confirm registry projection and no write operations.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":159402,"agent":"gpt-6.2-sol","at":"2026-12-20T21:44:14.411Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-e6ddaec7-all/record-v039-publications","wallMs":159402}
