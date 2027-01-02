---
id: c-3ddc0fa1
title: "Record the verified public npm 0.18.2 consumer"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T03:35:02.154Z
shipped-in:
  - "916e9aa184bafc43051971f739ff51b28b70f49f"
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
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-public-0.18.2.md`
- **Gate**: none
- **Decisions**: Reuse the protected npm registrar and the isolated public consumer. Keep the main promotion authority, preserve every other registry receipt, and report only verified public versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.48.0 ts/v0.18.2 52217170602 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof."
  - "Run `bun run validate` and verify the ordinary installation in the public matrix."
- shipped-in: `89e6974b9f58`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 916e9aa184ba, no gate to run; acceptance 2/2: (1) Read-only GitHub evidence shows run 52217170602 succeeded as workflow_dispatch on main at the exact certified commit 6de7d4b621d21d0b76ffae4ad30ce08a73a2f88c; … (2) The recorded validate log passes. The Linux x64 glibc Node 22.24.0 unpinned npm install resolved 0.18.2 as its only top-level package, matched npm integrity, a… — Independent Luna review: exact workflow, archive, tags, consumer proof and validate evidence agree. The receipt is scoped to verified npm publication and this consumer; unrelated registry receipts and all previously recorded npm versions are preserved.

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.48.0 ts/v0.18.2 52217170602 1 --consumer-proof=CHECKPOINT_JSON` after exact OIDC publication and qualified public proof.
- Run `bun run validate` and verify the ordinary installation in the public matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":415184,"agent":"gpt-6.2-sol","at":"2026-12-28T03:35:09.816Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-3ddc0fa1-all/record-0182-npm-consumer","wallMs":1829184}
