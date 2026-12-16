---
id: c-2cfa7d40
title: "Record the verified YamPdf 0.14.2 pre-alpha npm publication"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T06:50:41.904Z
shipped-in:
  - "19cc73495c8e03dc581bd878aa4a3c2631fc8c23"
---

# c-2cfa7d40 — Record the verified YamPdf 0.14.2 pre-alpha npm publication

## goal

Reflect the authorized public npm publication in the release ledger once the exact protected OIDC and public package evidence both verify.

## why

Protected YamPdf v0.34.1 carries TS v0.14.2. The Git release has its own verified record. Store the npm receipt only from the successful matching workflow, public dist-tags, archive and attachment.

## non-goals

- Change Git tags, project stage or prior receipts.
- Publish another package or deploy production.

## slices

- global_gate: none

### S1 — Record the exact public npm tarball and lifecycle receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Use the existing npm recorder, including the original successful attempt, integrity and the paired GitHub Release attachment. Preserve all earlier receipts and confirm the Git release pointer remains v0.34.1.
- acceptance:
  - "Run `npm view yampdf dist-tags --json` and independently verify `0.14.2` is actually exposed at latest and prealpha with the historical alpha tag preserved."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.34.1 ts/v0.14.2 49733842031 1` twice, confirming exact certified commit and tarball SHA-256, byte idempotence, and preservation of the prior versions and receipts."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail`, `bun run typecheck` and `bun run validate` before independent review."
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/record-npm.spec.ts @7169321
- ledger: {"activeMs":102466,"agent":"gpt-6.2-sol","at":"2026-12-16T06:53:54.466Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-2cfa7d40-S1/record-the-verified-yampdf-0-14-2-pre-alpha-npm","wallMs":102466}
- shipped-in: `30676da4788d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/record-npm.spec.ts @7169321
- review-log: approved by gpt-5.6-luna — verified at 19cc73495c8e, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 3/3: (1) npm reports latest/prealpha 0.14.2 and alpha 0.14.0-alpha.1. (2) Both recorder runs verified the existing receipt and produced identical releases/state.json SHA; exact run 49733842031 attempt 1 and tarball integrity were pre… (3) 38 tests passed, 0 failed, 241 expectations; typecheck and validate passed. — Genuine independent Luna review of exact delivery 19cc73495c8e03dc581bd878aa4a3c2631fc8c23. Verified public npm 0.14.2 receipt, prior history, recorder idempotence and all gates; no publication performed.

## acceptance

- Run `npm view yampdf dist-tags --json` and independently verify `0.14.2` is actually exposed at latest and prealpha with the historical alpha tag preserved.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.34.1 ts/v0.14.2 49733842031 1` twice, confirming exact certified commit and tarball SHA-256, byte idempotence, and preservation of the prior versions and receipts.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail`, `bun run typecheck` and `bun run validate` before independent review.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T06:50:46.819Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2cfa7d40-all/work"}
