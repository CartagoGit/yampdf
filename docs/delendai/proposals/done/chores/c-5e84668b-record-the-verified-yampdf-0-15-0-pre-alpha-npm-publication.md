---
id: c-5e84668b
title: "Record the verified YamPdf 0.15.0 pre-alpha npm publication"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:18:46.634Z
shipped-in:
  - "cb0386dd62a7d3b6bdfb3a9605c276cd7ff6aca5"
---

# c-5e84668b — Record the verified YamPdf 0.15.0 pre-alpha npm publication

## goal

Reflect the authorized public npm publication in the release ledger once the exact protected OIDC and public package evidence both verify.

## why

Protected YamPdf v0.35.0 carries TS v0.15.0. The Git release has its own verified record. Store the npm receipt only from the successful matching workflow, public dist-tags, archive and attachment.

## non-goals

- Change Git tags, project stage or prior receipts.
- Publish another package or deploy production.

## slices

- global_gate: none

### S1 — Record the exact public npm tarball and lifecycle receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Use the existing npm recorder, including the original successful attempt, integrity and the paired GitHub Release attachment. Preserve all earlier receipts and confirm the Git release pointer remains v0.35.0.
- acceptance:
  - "Run `npm view yampdf dist-tags --json` and independently verify `0.15.0` is actually exposed at latest and prealpha with the historical alpha tag preserved."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.35.0 ts/v0.15.0 50588056645 1` twice, confirming exact certified commit and tarball SHA-256, byte idempotence, and preservation of the prior versions and receipts."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail`, `bun run typecheck` and `bun run validate` before independent review."
- ledger: {"activeMs":47318,"agent":"gpt-6.2-sol","at":"2026-12-20T06:22:05.318Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5e84668b-S1/record-the-verified-yampdf-0-15-0-pre-alpha-npm","wallMs":47318}
- shipped-in: `cb0386dd62a7`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at cb0386dd62a7, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 3/3: (1) Independent npm view returned alpha 0.14.0-alpha.1, latest 0.15.0, prealpha 0.15.0; public-npm-dist-tags.json agrees. (2) reconcile-npm-owned.log records the verified npm receipt then reports 'Verified the existing npm receipt'; exact release state records commit 9658cd395e1e996a4… (3) Independent run: 38 tests pass, 0 fail, 241 assertions; typecheck exits 0; validate PASS. — Independent Luna review of exact cb0386dd / canonical 0c1ebe8297c7902b32286c44deb120f723a869e6. Source diff is releases/state.json only. No registry/deploy action taken.

## acceptance

- Run `npm view yampdf dist-tags --json` and independently verify `0.15.0` is actually exposed at latest and prealpha with the historical alpha tag preserved.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.35.0 ts/v0.15.0 50588056645 1` twice, confirming exact certified commit and tarball SHA-256, byte idempotence, and preservation of the prior versions and receipts.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail`, `bun run typecheck` and `bun run validate` before independent review.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:18:54.778Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5e84668b-all/work"}
