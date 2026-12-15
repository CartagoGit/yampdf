---
id: c-b60089a4
title: "Reconcile the certified YamPdf 0.31.0 release and public npm receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T16:30:51.126Z
shipped-in:
  - "9425bfcfea76"
---

# c-b60089a4 — Reconcile the certified YamPdf 0.31.0 release and public npm receipt

## goal

Record the exact protected v0.31.0 release and the verified npm 0.13.0 OIDC receipt in the canonical ledger, while rehydrating develop from the certified main merge.

## why

Protected promotion #58 merged the reviewed candidate ebe50f907 into main at 7a5e9f59fb95918bc6a57b397564cab7f0f961fc. The Git release and authorized registry outcome have distinct evidence and must be recorded mechanically.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Record the protected v0.31.0 release and npm receipt
- **Status**: done
- **DependsOn**: [c-4cdd829a S1, c-5453734a S1]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join the exact validated main commit in the owned unit; only write the ledger through the established Release Engine. Preserve every registry receipt already present on develop. Verify the OIDC receipt after recording Git, preserving both previous receipts and the linked historical Git ledger entries.
- acceptance:
  - "Run `bun run release:plan --json` and verify the exact public v0.31.0 tag points to the protected main merge and supplies its certified component baseline."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.31.0^{commit}") --tag=v0.31.0` twice, comparing ledger bytes. Preserve earlier publications and verify the Composer adopted core version."
  - "Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.31.0 ts/v0.13.0 49589976952 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt."
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @b3c1f7d
- ledger: {"activeMs":536828,"agent":"gpt-6-luna","at":"2026-12-15T16:59:43.828Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-b60089a4-S1/reconcile-0-31-0-and-npm","wallMs":1901828}
- shipped-in: `9425bfcfea76`
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @b3c1f7d
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @b3c1f7d
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @b3c1f7d
- review-log: approved by gpt-5.6-luna — verified at 9425bfcfea76, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 5/5: (1) retained release receipts and distribution tests confirm v0.31.0 tag/main ancestry and certified component baseline; exact public Git/npm evidence is preserved (2) retained reconcile-npm and republish logs show record commands repeated idempotently while preserving historic receipts and Composer adopted core (3) bun run validate and typecheck passed; retained rehydration evidence does not alter product version manifests (4) retained official OIDC success run 49589976952 attempt 1, Git asset SHA and npm public latest/prealpha 0.13.0 agree; cold public npm retry rendered 1 page and … (5) record-npm plus distribution suites passed 21/21 with 146 assertions and validate passed — Independent gpt-5.6-luna review in G48. Exact ledger source 9425bfcfea76 reviewed; prior Git-only source d7e031835 and integration fb29612f are accounted for. Receipts, OIDC run, public lifecycle, tarball integrity and cold npm smoke are consistent. Approval scoped to c-b60089a4; no additional publication performed.

## acceptance

- Run `bun run release:plan --json` and verify the exact public v0.31.0 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.31.0^{commit}") --tag=v0.31.0` twice, comparing ledger bytes. Preserve earlier publications and verify the Composer adopted core version.
- Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.31.0 ts/v0.13.0 49589976952 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T16:30:58.902Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-b60089a4-all-G2/work"}
