---
id: x-26259903
title: "Show certified public C and C++ archives in Downloads"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T11:20:09.662Z
---

# x-26259903 — Show certified public C and C++ archives in Downloads

## goal

Record the existing verified public C and C++ archive in the release ledger and project its exact installation identity into the shared Downloads catalog.

## why

The successful v0.50.1 Docs artifact 18045377415 renders C and C++ 0.17.3 as pending, although the exact Linux x64 glibc archive at core/v0.17.3 passed both isolated public consumers. The current native catalog always returns pending.

## non-goals

- Publishing a new archive, changing the core package version, deploying Pages, or treating the C and C++ archive as a crates.io receipt.

## slices

- global_gate: none

### S1 — Record a verified shared native archive independently of the crate
- **Status**: review
- **Files**: `releases/state.json`, `tools/scripts/package/public-distribution-matrix.script.ts`, `new:tools/scripts/release/engine/record-native-sdk.script.ts`, `new:tools/scripts/release/engine/tests/record-native-sdk.spec.ts`
- **Gate**: none
- **Decisions**: Reuse the anonymous public archive, attestation, exact source and paired C/C++ consumer checks in the distribution matrix. Store one receipt per certified core version and preserve all unrelated registry receipts. Require both consumers of the same archive before recording; make replay idempotent and reject a conflicting archive.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-native-sdk.spec.ts` with exact, mismatched and replayed inputs."
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` and record the ordinary public Linux x64 glibc evidence for core/v0.17.3 with both consumers."
  - "Run `bun run validate`."
- shipped-in: `d9f40d11c40e`
- ledger: {"activeMs":69099,"agent":"gpt-6.2-sol","at":"2026-12-28T11:25:26.099Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-26259903-S1/show-certified-public-c-and-c-archives-in","wallMs":69099}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-native-sdk.spec.ts @526ab70
- criterion-evidence: 2 pass tools/scripts/package/public-distribution-matrix.spec.ts @526ab70

### S2 — Project the exact archive and installation into public Downloads
- **Status**: review
- **Files**: `libs/package-downloads/native-distribution.service.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/docs/tests/downloads.spec.ts`, `apps/docs/tests/distribution-ledger.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the shared native lane and installation builders. Project an available archive only from a matching verified receipt for the active core tag, digest and target. Keep the pending state for absent or stale receipts. Present the one Linux x64 glibc target, authoritative checksum and separate C and C++ installation commands in the English and Spanish catalog and detail pages.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts apps/docs/tests/distribution-ledger.spec.ts` for current, missing and stale evidence and for both locales."
  - "Run `bun run docs:build` and verify the exported catalog and the two native installation pages against the reconciled ledger."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `a2a8517a8787`
- ledger: {"activeMs":208050,"agent":"gpt-6.2-sol","at":"2026-12-28T11:32:21.050Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-26259903-S2/show-certified-public-c-and-c-archives-in","wallMs":208050}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts,apps/docs/tests/distribution-ledger.spec.ts @02c1dd6

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-native-sdk.spec.ts` with exact, mismatched and replayed inputs.
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` and record the ordinary public Linux x64 glibc evidence for core/v0.17.3 with both consumers.
- Run `bun run validate`.
- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts apps/docs/tests/distribution-ledger.spec.ts` for current, missing and stale evidence and for both locales.
- Run `bun run docs:build` and verify the exported catalog and the two native installation pages against the reconciled ledger.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T11:20:15.947Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-26259903-all/work"}
