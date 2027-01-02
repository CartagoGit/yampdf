---
id: c-c1dda117
title: "Record the verified public npm 0.18.3 consumer"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.50
createdAt: 2026-12-28T06:27:36.648Z
shipped-in:
  - "9eb08a3aed115affedaa5e2e893280caa8d8fafc"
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
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-public-0.18.3.md`
- **Gate**: none
- **Decisions**: Reuse the protected npm registrar and the isolated public consumer. Keep the main promotion authority, preserve every other registry receipt, and report only verified public versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.49.0 ts/v0.18.3 52237479435 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof."
  - "Run `bun run validate` and verify the ordinary installation in the public matrix."
- shipped-in: `c59abe8cccb0`
- ledger: {"activeMs":57970,"agent":"gpt-6.2-sol","at":"2026-12-28T06:46:24.970Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c1dda117-S1/record-the-verified-public-npm-0-18-3-consumer","wallMs":57970}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 9eb08a3aed11, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 2/2: (1) OIDC workflow 52237479435 attempt 1 published yampdf 0.18.3 successfully at commit 7015aa4ded4e1e710f0a0a6dbe1120a9f41fb54b and archive SHA256 05160fa862095089… (2) Ordinary public consumer protocol public-installed-default-render-v1 is recorded with consumer SHA256 380f4ac806154e3e720c6e7cf4a4af12c72b134e7d3212f24c31208a1… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.49.0 ts/v0.18.3 52237479435 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof.
- Run `bun run validate` and verify the ordinary installation in the public matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T06:27:42.571Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c1dda117-all/record-npm-0183"}
