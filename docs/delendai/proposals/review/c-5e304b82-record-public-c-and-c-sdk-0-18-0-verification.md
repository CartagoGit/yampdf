---
id: c-5e304b82
title: "Record public C and C++ SDK 0.18.0 verification"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:58:45.007Z
---

# c-5e304b82 — Record public C and C++ SDK 0.18.0 verification

## goal

Record the successful public C99 and C++11 consumer verification for the exact published native SDK.

## why

The archive, companion checksum and attestation are public under core/v0.18.0. The independent consumer accepted both installed SDKs, but the alpha matrix still waits for the receipt in the ledger.

## non-goals

- Changing the archive, publishing any new asset, or changing the crates.io receipt.

## slices

- global_gate: none

### S1 — Admit both installed consumers for the exact attested public archive
- **Status**: pending
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/public-native-sdk-0.18.0.md`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-native-sdk.script.ts --tag=v0.56.0 --record` in the owned unit and verify that the only ledger change is the attested native receipt for 0.18.0."
  - "Run `bun test tools/scripts/release/engine/tests/record-native-sdk.spec.ts` and `bun run validate`."
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-native-sdk.spec.ts @dc37c11
- shipped-in: `2d5f9c121844`
- ledger: {"activeMs":75885,"agent":"gpt-6.2-sol","at":"2026-12-29T00:04:27.885Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5e304b82-S1/record-public-c-and-c-sdk-0-18-0-verification","wallMs":75885}

## acceptance

- Run `bun tools/scripts/release/engine/record-native-sdk.script.ts --tag=v0.56.0 --record` in the owned unit and verify that the only ledger change is the attested native receipt for 0.18.0.
- Run `bun test tools/scripts/release/engine/tests/record-native-sdk.spec.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:58:51.389Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5e304b82-all-G11/record-public-native-sdk-0180"}
