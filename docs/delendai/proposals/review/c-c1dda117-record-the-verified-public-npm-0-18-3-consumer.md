---
id: c-c1dda117
title: "Record the verified public npm 0.18.3 consumer"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.50
createdAt: 2026-12-28T06:27:36.648Z
---

# c-c1dda117 — Record the verified public npm 0.18.3 consumer

## goal

Record the independently released npm package after verifying protected publication, an ordinary public install, and disconnected rendering.

## why

The pre-alpha Git release advances Node to 0.18.3, while the public ledger must preserve previous receipts until the exact version and runnable consumer have been verified.

## non-goals

- No registry uploads, retagging, lifecycle changes or deployments from this ledger unit.

## slices

- global_gate: none

### S1 — Record exact npm package bytes and ordinary consumer proof
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-public-0.18.3.md`
- **Gate**: none
- **Decisions**: Reuse the protected npm registrar and the isolated public consumer. Keep the main promotion authority, preserve every other registry receipt, and report only verified public versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.49.0 ts/v0.18.3 52237479435 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof."
  - "Run `bun run validate` and verify the ordinary installation in the public matrix."
- shipped-in: `c59abe8cccb0`
- ledger: {"activeMs":57970,"agent":"gpt-6.2-sol","at":"2026-12-28T06:46:24.970Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c1dda117-S1/record-the-verified-public-npm-0-18-3-consumer","wallMs":57970}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.49.0 ts/v0.18.3 52237479435 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof.
- Run `bun run validate` and verify the ordinary installation in the public matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T06:27:42.571Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c1dda117-all/record-npm-0183"}
