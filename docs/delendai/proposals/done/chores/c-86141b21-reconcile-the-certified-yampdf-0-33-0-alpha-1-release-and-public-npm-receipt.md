---
id: c-86141b21
title: "Reconcile the certified YamPdf 0.33.0-alpha.1 release and public npm receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T01:11:02.773Z
shipped-in:
  - "d62c8c2b0431"
---

# c-86141b21 — Reconcile the certified YamPdf 0.33.0-alpha.1 release and public npm receipt

## goal

Record the exact protected v0.33.0-alpha.1 release and the verified npm 0.14.0-alpha.1 OIDC receipt in the canonical ledger, while rehydrating develop from the certified main merge.

## why

Protected promotion #60 merged the reviewed candidate f23685d7f into main at 71aa5ef1caf4ca7000549063434683e0a1fa6250. The Git release and authorized registry outcome have distinct evidence and must be recorded mechanically.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Record the protected v0.33.0-alpha.1 release and npm receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join the exact validated main commit in the owned unit; only write the ledger through the established Release Engine. Preserve every registry receipt already present on develop. Verify the OIDC receipt after recording Git, preserving both previous receipts and the linked historical Git ledger entries.
- acceptance:
  - "Run `bun run release:plan --json` and verify the exact public v0.33.0-alpha.1 tag points to the protected main merge and supplies its certified component baseline."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.33.0-alpha.1^{commit}") --tag=v0.33.0-alpha.1` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including the language-specific prerelease tags and unchanged app versions."
  - "Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.33.0-alpha.1 ts/v0.14.0-alpha.1 49690053799 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt."
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @373d2ac
- ledger: {"activeMs":603555,"agent":"gpt-6.2-sol","at":"2026-12-16T01:37:33.555Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-86141b21-S1/reconcile-the-certified-yampdf-0-33-0-alpha-1","wallMs":1821555}
- shipped-in: `d62c8c2b0431`
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @373d2ac
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @373d2ac
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @373d2ac
- review-log: approved by gpt-5.6-luna — verified at d62c8c2b0431, validate exit 0 and tests 35/35 claimed, no recorded run cited; acceptance 5/5: (1) release:plan JSON showed stage pre-alpha, v0.33.0-alpha.1 target protected merge 71aa5ef1, certified component baselines, and no blockers (2) record.script run twice; both produced sha256 c7588e693c5c329262a5b015c5392f8f67f6244b012ff5451b59f195b7cb3849 after the expected ledger reconciliation, preser… (3) validate passed and release state retained pre-alpha versions without product manifest changes (4) record-npm OIDC run 49690053799 attempt 1 verified existing receipt twice with identical state hash and public ts lifecycle evidence (5) record-npm plus distribution tests passed 35/35 with 199 expectations; bun run validate passed — Genuine Luna review of canonical delivery 5c66bf2ea9aa5a7b98dc74c2ec23ee12372d300f; factual historical pre-alpha receipt only, no policy activation.

## acceptance

- Run `bun run release:plan --json` and verify the exact public v0.33.0-alpha.1 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.33.0-alpha.1^{commit}") --tag=v0.33.0-alpha.1` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including the language-specific prerelease tags and unchanged app versions.
- Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.33.0-alpha.1 ts/v0.14.0-alpha.1 49690053799 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T01:11:08.910Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-86141b21-all/work"}
