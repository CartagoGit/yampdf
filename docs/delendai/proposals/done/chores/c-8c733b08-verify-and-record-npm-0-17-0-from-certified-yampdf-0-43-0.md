---
id: c-8c733b08
title: "Verify and record npm 0.17.0 from certified YamPdf 0.43.0"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T17:02:31.568Z
shipped-in:
  - "784a32ceaf5ff93df45bfda63d36992ef6063357"
---

# c-8c733b08 — Verify and record npm 0.17.0 from certified YamPdf 0.43.0

## goal

Record the exact public npm publication from the certified OIDC run, and verify an ordinary public install and disconnected render before declaring the npm lane verified.

## why

The Git tags and eight worker assets are already bound to the exact v0.43.0 main merge. The npm stage, publisher result, public archive integrity, and independent consumer qualification are separate evidence.

## non-goals

- No npm upload, dist-tag changes, alias publication, or production deploy.
- Preserve every other registry receipt and publication qualification.

## slices

- global_gate: none

### S1 — Verify the npm artifact and ordinary consumer before recording it
- **Status**: done
- **DependsOn**: [c-2db4aea4, c-d70eadb7]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-0.17.0-publication.md`
- **Gate**: type
- **Decisions**: Admit only the exact existing OIDC run 52140191023 for v0.43.0 and ts/v0.17.0. Use the existing public consumer runner against the actual npm endpoint. Keep package history and other registry receipts intact, record installer and render evidence with their exact hashes, and refuse partial or mismatched proofs.
- acceptance:
  - "Run `bun run release npm-status 0.43.0` and `bun tools/scripts/package/public-consumer-proof.script.ts npm 0.17.0 7249c22bc038ce36944724402e58e4f895307068 --output=ABS_NEW_CHECKPOINT_JSON --live` to verify the exact public tarball, ordinary installation and the disconnected warm PDF."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.43.0 ts/v0.17.0 52140191023 1` once the publication evidence is verified. Record the independent consumer evidence and preserve existing receipts."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts` and `bun run validate`. "
- shipped-in: `9d1b5d0fa44d`
- ledger: {"activeMs":59301,"agent":"gpt-6.2-sol","at":"2026-12-27T17:23:08.301Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-8c733b08-S1/verify-npm-0-17-0","wallMs":59301}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/record-npm.spec.ts @518e784
- review-log: approved by mai-code-2-flash — verified at 784a32ceaf5f, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 3/3: (1) Public yampdf 0.17.0 tarball is 56841 bytes with SHA256 0354888932b6dca4e33f3cd4d2c20d0bbcfac31aad5bf9fdeb4bbc54f721a6be (2) OIDC workflow 52140191023 attempt 1 succeeded at commit 7249c22bc038ce36944724402e58e4f895307068 and the independent ordinary install plus disconnected warm re… (3) The receipt test 64 pass suite, public-distribution-matrix and validate passed with prior npm history preserved — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun run release npm-status 0.43.0` and `bun tools/scripts/package/public-consumer-proof.script.ts npm 0.17.0 7249c22bc038ce36944724402e58e4f895307068 --output=ABS_NEW_CHECKPOINT_JSON --live` to verify the exact public tarball, ordinary installation and the disconnected warm PDF.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.43.0 ts/v0.17.0 52140191023 1` once the publication evidence is verified. Record the independent consumer evidence and preserve existing receipts.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T17:02:39.147Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-8c733b08-all/work"}
