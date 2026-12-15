---
id: c-1252c452
title: "Reconcile the certified YamPdf 0.32.0 release and public npm receipt"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:10:02.486Z
---

# c-1252c452 — Reconcile the certified YamPdf 0.32.0 release and public npm receipt

## goal

Record the exact protected v0.32.0 release and the verified npm 0.13.1 OIDC receipt in the canonical ledger, while rehydrating develop from the certified main merge.

## why

Protected promotion #59 merged the reviewed candidate fba85a7d4 into main at 7625c5644d2afde7f5c50c26ba534e22e486f39f. The Git release and authorized registry outcome have distinct evidence and must be recorded mechanically.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Record the protected v0.32.0 release and npm receipt
- **Status**: pending
- **DependsOn**: [c-b60089a4 S1, c-f5f8c7f8 S1]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join the exact validated main commit in the owned unit; only write the ledger through the established Release Engine. Preserve every registry receipt already present on develop. Verify the OIDC receipt after recording Git, preserving both previous receipts and the linked historical Git ledger entries.
- acceptance:
  - "Run `bun run release:plan --json` and verify the exact public v0.32.0 tag points to the protected main merge and supplies its certified component baseline."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.32.0^{commit}") --tag=v0.32.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including unchanged PHP."
  - "Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.32.0 ts/v0.13.1 49635551142 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt."
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @fb03982
- ledger: {"activeMs":755763,"agent":"gpt-6.2-sol","at":"2026-12-15T20:56:43.763Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-1252c452-S1/reconcile-the-certified-yampdf-0-32-0-release","wallMs":3092763}
- shipped-in: `98338010e586`

## acceptance

- Run `bun run release:plan --json` and verify the exact public v0.32.0 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.32.0^{commit}") --tag=v0.32.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including unchanged PHP.
- Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.32.0 ts/v0.13.1 49635551142 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:10:11.097Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-1252c452-all/work"}
