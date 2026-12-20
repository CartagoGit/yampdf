---
id: c-cfb1850e
title: "Record the verified YamPdf 0.15.1 pre-alpha npm publication"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T10:31:30.642Z
shipped-in:
  - "710b1a914e33"
---

# c-cfb1850e — Record the verified YamPdf 0.15.1 pre-alpha npm publication

## goal

Reflect the authorized public npm publication in the release ledger once the exact protected OIDC and public package evidence both verify.

## why

Protected YamPdf v0.36.0 carries TS v0.15.1. The Git release has its own verified record. Store the npm receipt only from the successful matching workflow, public dist-tags, archive and attachment.

## non-goals

- Change Git tags, project stage or prior receipts.
- Publish another package or deploy production.

## slices

- global_gate: none

### S1 — Record the exact public npm tarball and lifecycle receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Use the existing npm recorder, including the original successful attempt, integrity and the paired GitHub Release attachment. Preserve all earlier receipts and confirm the Git release pointer remains v0.36.0.
- acceptance:
  - "Run `npm view yampdf dist-tags --json` and independently verify `0.15.1` is actually exposed at latest and prealpha with the historical alpha tag preserved."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.36.0 ts/v0.15.1 50610696242 1` twice, confirming exact certified commit and tarball SHA-256, byte idempotence, and preservation of the prior versions and receipts."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail`, `bun run typecheck` and `bun run validate` before independent review."
- shipped-in: `710b1a914e33`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 710b1a914e33, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 3/3: (1) npm registry reported prealpha and latest at 0.15.1 while alpha remains 0.14.0-alpha.1 (2) Ran the exact recorder command twice in the review worktree; both reported the existing receipt verified and releases/state.json retained the same SHA-256 852b… (3) Focused release-recorder and distribution suites passed 38/38 with 241 assertions; bun run typecheck and bun run validate both exited 0 — Independent review in gpt-6-luna G77. Rechecked the actual public npm dist-tags and exact archive/release integrity before this unit; the protected publish workflow run 50610696242 attempt 1 is successful with Node 26.5.1 and npm provenance, and its archived public tarball SHA-256 matches the ledger. No unrelated files are in the slice.

## acceptance

- Run `npm view yampdf dist-tags --json` and independently verify `0.15.1` is actually exposed at latest and prealpha with the historical alpha tag preserved.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.36.0 ts/v0.15.1 50610696242 1` twice, confirming exact certified commit and tarball SHA-256, byte idempotence, and preservation of the prior versions and receipts.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail`, `bun run typecheck` and `bun run validate` before independent review.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T10:31:38.906Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-cfb1850e-all-G5/work"}
