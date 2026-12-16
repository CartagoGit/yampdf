---
id: c-28b4e3d9
title: "Reconcile the certified YamPdf 0.33.0 pre-alpha release and npm receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T02:33:25.550Z
shipped-in:
  - "a8909ed0a3db"
---

# c-28b4e3d9 — Reconcile the certified YamPdf 0.33.0 pre-alpha release and npm receipt

## goal

Record the exact protected v0.33.0 pre-alpha release and verified npm 0.14.0 OIDC receipt in the canonical ledger, while rehydrating develop from the certified main merge.

## why

Protected promotion #61 merged the reviewed candidate c97ea047 into main at f316236f389b543f4a3ceb57ed301e6cb788ee9a. The corrected default must be recorded mechanically while preserving the separately released alpha history.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Record the protected v0.33.0 release and restored pre-alpha npm default
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join the exact validated main commit in the owned unit and write the ledger through the established Release Engine. Preserve every registry receipt already present on develop, including the historical alpha. Verify the OIDC receipt after recording Git, with latest and prealpha on numeric 0.14.0 and alpha retaining its historical version.
- acceptance:
  - "Run `bun run release:plan --json` and verify the exact public v0.33.0 tag points to the protected main merge and supplies its certified component baseline."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.33.0^{commit}") --tag=v0.33.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including the language-specific prerelease tags and unchanged app versions."
  - "Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.33.0 ts/v0.14.0 49702327689 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence. Verify the latest and prealpha tags select 0.14.0 and retain the prior alpha receipt."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt."
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @c3bf942
- ledger: {"activeMs":465273,"agent":"gpt-6.2-sol","at":"2026-12-16T03:00:59.273Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-28b4e3d9-S1/reconcile-the-certified-yampdf-0-33-0-pre-alpha","wallMs":1845273}
- shipped-in: `a8909ed0a3db`
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @c3bf942
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @c3bf942
- criterion-evidence: 5 pass tools/scripts/release/engine/tests/record-npm.spec.ts @c3bf942
- review-log: approved by gpt-5.6-luna — verified at a8909ed0a3db, validate exit 0 and tests 37/37 claimed, no recorded run cited; acceptance 5/5: (1) release:plan confirmed v0.33.0 pre-alpha baseline and exact protected release ancestry (2) record.script ran twice with identical sha256 2220e90f2995046f7d006e5afbeb424eb2a6616665bd38720310d8fcdf0c3fff, preserving component versions and alpha history (3) validate passed and release state retained numeric pre-alpha versions without manifest changes (4) record-npm OIDC 49702327689 attempt 1 verified ts/v0.14.0 twice with identical state hash and latest/prealpha selection while alpha remained historical (5) record-npm plus distribution tests passed 37/37 with 224 expectations; typecheck and validate passed — Genuine Luna review on canonical delivery 2d149dec7; numeric pre-alpha receipt only, no promotion or publication by reviewer.

## acceptance

- Run `bun run release:plan --json` and verify the exact public v0.33.0 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.33.0^{commit}") --tag=v0.33.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including the language-specific prerelease tags and unchanged app versions.
- Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.33.0 ts/v0.14.0 49702327689 1` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence. Verify the latest and prealpha tags select 0.14.0 and retain the prior alpha receipt.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T02:33:30.940Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-28b4e3d9-all/work"}
