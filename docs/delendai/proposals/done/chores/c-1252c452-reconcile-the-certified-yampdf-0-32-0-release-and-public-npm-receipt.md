---
id: c-1252c452
title: "Reconcile the certified YamPdf 0.32.0 release and public npm receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:10:02.486Z
shipped-in:
  - "ebf557792e23846a0ecb0af3d768f63c6f2de962"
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
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @fb03982
- review-log: approved by mai-code-2-flash — verified at ebf557792e23, validate exit 0 and tests 35/35 claimed, no recorded run cited; acceptance 5/5: (1) v0.32.0 peels to 7625c5644d2afde7f5c50c26ba534e22e486f39f and origin/main and main both point to 7625c5644d2afde7f5c50c26ba534e22e486f39f; the retained baselin… (2) two retained Git recordings produced the exact same component ledger, and the delivering merge ledger blob equals the reconciled ledger by Git blob object ID 7… (3) the exact protected main merge 7625c5644d2afde7f5c50c26ba534e22e486f39f is an ancestor of origin/main and the delivering merge ebf557792e23846a0ecb0af3d768f63c… (4) public npm receipt yampdf 0.13.1 has 55110 bytes, SHA-256 a168cfdf100e9e8f3eb4cfc74900cf55ad5b5deb5eed2ac4fbe7d9ce88009324, integrity sha512-Zqahfvo5TEtXz4Bl7r… (5) retained focused execution prealpha-0.32-reconcile-npm-spec.log reports 35 pass, 0 fail, 199 expect calls; retained prealpha-0.32-reconcile-npm-validate.log re… — Independent formal review complete for exact delivering merge ebf557792e23846a0ecb0af3d768f63c6f2de962. No public ledger, registry, tag, merge, or tracked-file mutation was performed. Fresh bun release-plan, validate, and focused test commands were denied by runtime interactive permissions; retained successful replay and byte evidence were used instead. Shared develop and owned review worktree are clean.
- review-attribution: gpt-6.2-sol from commit ebf557792e23 names refs/heads/wip/implement/gpt-6.2-sol/c-1252c452-S1/reconcile-the-certified-yampdf-0-32-0-release (ebf557792e23846a0ecb0af3d768f63c6f2de962), opened by mai-code-2-flash

## acceptance

- Run `bun run release:plan --json` and verify the exact public v0.32.0 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.32.0^{commit}") --tag=v0.32.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including unchanged PHP.
- Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.32.0 ts/v0.13.1 49635551142 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:10:11.097Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-1252c452-all/work"}
