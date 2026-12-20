---
id: x-4e6e56f2
title: "Record current Composer p2 publication provenance without stale Packagist inventory gates"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T18:42:34.349Z
---

# x-4e6e56f2 — Record current Composer p2 publication provenance without stale Packagist inventory gates

## goal

Use fresh expanded Composer metadata for current exact PHP publication and record actual public default-consumer evidence, preserving immutable historical inventory and existing publication receipts.

## why

Public PHP0.13.1 exact and default installation/render passed and12 wrong versions were reversibly retired, but cached full Packagist JSON still reports old inventory. Current Composer p2 is authoritative for availability; cached inventory must not gate or mislabel actual publication.

## non-goals

- No registry writes, credential reads, package installs or republishing; only anonymous public reads and local owned ledger recording.
- No PHP production input/version/pin changes, no loss of npm receipt/history or12 historical wrong-version reservations.
- No fabricated public version or default-consumer proof, no cyclic import from observer into privileged cleanup tool.

## slices

- global_gate: none

### S1 — Share bounded Composer metadata reader and record exact current public PHP evidence
- **Status**: review
- **Files**: `new:tools/scripts/release/engine/composer-metadata.service.ts`, `new:tools/scripts/release/engine/tests/composer-metadata.spec.ts`, `tools/scripts/release/engine/retire-packagist-versions.script.ts`, `tools/scripts/release/engine/reconcile-packagist.script.ts`, `tools/scripts/release/engine/record-packagist.script.ts`, `tools/scripts/release/engine/tests/reconcile-packagist.spec.ts`, `tools/scripts/release/engine/tests/record-packagist.spec.ts`, `tools/scripts/package/public-consumer-receipt.service.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `docs/distribution.md`, `releases/state.json`
- **Gate**: type
- **Decisions**: Extract the existing x71 bounded anonymous fresh Composer p2 GET and strict composer/2.0 omitted-field/__unset expansion into a shared read-only service. Keep numeric canonical source/dist checks and finite deadlines/body/chunk bounds. Current release observer uses exact local qualified PHP alias/source expectation and p2 data only; historical full package API stays explicit inventory with its own endpoint/body digest. P2 observation has a distinct kind and actual endpoint/digest/date; absent/stale/malformed/conflicting responses never publish. Preserve all old full-API receipts and monotonically union immutable reservations; never clear old reservations after deletion. Deliberately admit new p2 publication evidence in Downloads while retaining old full-API receipt support and exact source/version/worker guards. Add explicit public-consumer receipt option to recorder; validate existing actual PHP default receipt against exact tagged adopted worker and engine pin, recording its digest/protocol/mode as real evidence, not candidate proof. Existing exact PHP cleanup receipt admission remains strict by default. Local recording runs only in the agent owned unit after Git release recording, fresh anonymous p2 verifies alias and current component source. Preserve actual default proof file unchanged. No registry mutation.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/composer-metadata.spec.ts tools/scripts/release/engine/tests/reconcile-packagist.spec.ts tools/scripts/release/engine/tests/record-packagist.spec.ts tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts --bail`; stale cached UI cannot gate current exact p2, malformed/minified/stale/mismatched p2 fails closed, reservations/history preserved."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`; retain current PHP production fingerprint and qualification."
  - "Run `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.38.0 --consumer-proof=<actual-default-receipt> --record` only inside owned unit; verify actual p2 alias/source, retain12 historic reservations plus correct alias, preserve npm0.15.1 receipt/history and actual public receipt unchanged."
- shipped-in: `1b4d98c8a3ab`
- review-state: in_review
- review-implementer: gpt-6.1-sol

## acceptance

- Run `bun test tools/scripts/release/engine/tests/composer-metadata.spec.ts tools/scripts/release/engine/tests/reconcile-packagist.spec.ts tools/scripts/release/engine/tests/record-packagist.spec.ts tools/scripts/release/engine/tests/retire-packagist-versions.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts --bail`; stale cached UI cannot gate current exact p2, malformed/minified/stale/mismatched p2 fails closed, reservations/history preserved.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`; retain current PHP production fingerprint and qualification.
- Run `bun tools/scripts/release/engine/record-packagist.script.ts --live --tag=v0.38.0 --consumer-proof=<actual-default-receipt> --record` only inside owned unit; verify actual p2 alias/source, retain12 historic reservations plus correct alias, preserve npm0.15.1 receipt/history and actual public receipt unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":580451,"agent":"gpt-6.1-sol","at":"2026-12-20T18:42:42.419Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-4e6e56f2-all-G8/composer-current-p2-evidence","wallMs":580451}
