---
id: c-c6458123
title: "Reconcile the protected YamPdf 0.35.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T05:52:22.137Z
---

# c-c6458123 — Reconcile the protected YamPdf 0.35.0 Git release

## goal

Rehydrate develop with protected promotion #73 and record the exact public pre-alpha release after verifying its tags and unchanged registry receipts.

## why

The Git release ledger follows the protected main merge. A public package is recorded only from a separately verified registry publication receipt.

## non-goals

- Modify the lifecycle, shipped tags, release assets, version manifests, or registry receipts.
- Publish to any package registry.

## slices

- global_gate: none

### S1 — Reconcile the verified Git release while preserving npm receipts
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join exact protected main from the owned unit and use the Release Engine recorder. Preserve npm published state and all receipt history, and verify the actual lifecycle tags independently.
- acceptance:
  - "Run `git rev-parse "refs/tags/v0.35.0^{commit}"` and confirm exact protected promotion #73 and the annotated pre-alpha component releases."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=9658cd395e1e996a4b87408d46f6f6272aaeeec8 --tag=v0.35.0` twice, confirming byte idempotence and matching component versions without changes to version manifests."
  - "Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify that the Git recorder preserves the prior stored npm 0.14.2 receipt and complete prior receipt history."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content."
- ledger: {"activeMs":647079,"agent":"gpt-6.2-sol","at":"2026-12-20T06:00:27.079Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c6458123-S1/reconcile-the-protected-yampdf-0-35-0-git","wallMs":647079}
- shipped-in: `edbed7c704fd`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `git rev-parse "refs/tags/v0.35.0^{commit}"` and confirm exact protected promotion #73 and the annotated pre-alpha component releases.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=9658cd395e1e996a4b87408d46f6f6272aaeeec8 --tag=v0.35.0` twice, confirming byte idempotence and matching component versions without changes to version manifests.
- Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify that the Git recorder preserves the prior stored npm 0.14.2 receipt and complete prior receipt history.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T05:52:31.334Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c6458123-all/work"}
