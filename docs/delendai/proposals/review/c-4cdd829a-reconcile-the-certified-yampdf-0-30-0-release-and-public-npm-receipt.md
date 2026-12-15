---
id: c-4cdd829a
title: "Reconcile the certified YamPdf 0.30.0 release and public npm receipt"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T14:00:04.983Z
---

# c-4cdd829a — Reconcile the certified YamPdf 0.30.0 release and public npm receipt

## goal

Rehydrate develop with the exact protected main release commit, record its component versions, and retain the new npm receipt once it is verified.

## why

The certified annotated tag and protected main merge define the Git release. Registry receipts are verified in their own workflow before recording publication. The exact GitHub-protected main merge and annotated tag point to 9da2863c35c1d6eb66079250cbad21887b1236c9.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Record and verify the tagged Git release and public npm receipt
- **Status**: review
- **DependsOn**: [c-ec56340b S1, c-fb35218c S1]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join the exact validated main commit in the owned unit; only write the ledger through the established Release Engine. Preserve every registry receipt already present on develop. Verify the OIDC receipt after recording Git, preserving both previous receipts and the linked historical Git ledger entries.
- acceptance:
  - "Run `bun run release:plan --json` and verify that the exact public v0.30.0 tag points to the protected main merge and supplies its certified component baseline."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse 'refs/tags/v0.30.0^{commit}') --tag=v0.30.0` twice and compare the resulting ledger bytes. Verify all recorded Git versions, retained registry receipts and Composer's adopted core version."
  - "Run `bun run validate` and verify that the published reconciliation integrates the exact protected main commit without changing product version manifests."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.30.0 ts/v0.12.0 49556284669 1` for the successful current attempt and confirm registry digest, both public lifecycle tags and the corresponding certified GitHub archive. Repeat until byte-idempotent."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt."
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @8fb10f1
- ledger: {"activeMs":769315,"agent":"gpt-6-luna","at":"2026-12-15T14:26:20.315Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-4cdd829a-S1/reconcile-0-30-0-and-npm","wallMs":2023315}
- shipped-in: `d5a851a093f4`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @8fb10f1

## acceptance

- Run `bun run release:plan --json` and verify that the exact public v0.30.0 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse 'refs/tags/v0.30.0^{commit}') --tag=v0.30.0` twice and compare the resulting ledger bytes. Verify all recorded Git versions, retained registry receipts and Composer's adopted core version.
- Run `bun run validate` and verify that the published reconciliation integrates the exact protected main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.30.0 ts/v0.12.0 49556284669 1` for the successful current attempt and confirm registry digest, both public lifecycle tags and the corresponding certified GitHub archive. Repeat until byte-idempotent.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T14:00:12.034Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-4cdd829a-all-G2/work"}
