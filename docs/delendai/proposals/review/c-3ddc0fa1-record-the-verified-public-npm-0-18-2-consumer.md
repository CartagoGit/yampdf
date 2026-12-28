---
id: c-3ddc0fa1
title: "Record the verified public npm 0.18.2 consumer"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T03:35:02.154Z
---

# c-3ddc0fa1 — Record the verified public npm 0.18.2 consumer

## goal

Record the independently released npm package after verifying protected publication, an ordinary public install, and disconnected rendering.

## why

The pre-alpha Git release advances Node to 0.18.2, while the public ledger must preserve previous receipts until the exact version and runnable consumer have been verified.

## non-goals

- No registry uploads, retagging, lifecycle changes or deployments from this ledger unit.

## slices

- global_gate: none

### S1 — Record exact npm package bytes and ordinary consumer proof
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-public-0.18.2.md`
- **Gate**: none
- **Decisions**: Reuse the protected npm registrar and the isolated public consumer. Keep the main promotion authority, preserve every other registry receipt, and report only verified public versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.48.0 ts/v0.18.2 52217170602 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof."
  - "Run `bun run validate` and verify the ordinary installation in the public matrix."
- shipped-in: `89e6974b9f58`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.48.0 ts/v0.18.2 52217170602 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof.
- Run `bun run validate` and verify the ordinary installation in the public matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":415184,"agent":"gpt-6.2-sol","at":"2026-12-28T03:35:09.816Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-3ddc0fa1-all/record-0182-npm-consumer","wallMs":1829184}
