---
id: c-ddfebfde
title: "Reconcile the protected YamPdf 0.37.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T16:55:06.028Z
---

# c-ddfebfde — Reconcile the protected YamPdf 0.37.0 Git release

## goal

Rehydrate develop with protected promotion #75 and record the exact public pre-alpha Git release while preserving verified registry receipts and the deferred PHP alias.

## why

The Git release ledger follows protected main merge b72554881b4195fcd31a447a7d772cb56bccf6d9. A public package is recorded only from a separately verified registry publication receipt. PHP 0.13.0 primary Git tag is separate from the deferred bare Composer alias pending official new worker adoption and actual installed default render.

## non-goals

- Modify the lifecycle, shipped tags, release assets, version manifests, or registry receipts.
- Publish to any package registry.

## slices

- global_gate: none

### S1 — Reconcile the verified Git release while preserving npm receipts
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join exact protected main from the owned unit and use the Release Engine recorder; preserve npm published state and all receipt history, and verify exact lifecycle tags. Verify PHP primary Git tag records deferred composerAlias and no public claim. Do not publish registry packages or alter historical receipts.
- acceptance:
  - "Run `git rev-parse "refs/tags/v0.37.0^{commit}"` and confirm exact protected promotion #75 and the annotated pre-alpha component releases; PHP primary Git tag 0.13.0 is separate from deferred numeric alias."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=b72554881b4195fcd31a447a7d772cb56bccf6d9 --tag=v0.37.0` twice, confirming byte idempotence and matching component versions without changes to manifests."
  - "Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify Git recorder preserves stored npm0.15.1 receipt and all historic receipt data."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against ledger-only content."
- shipped-in: `5793c5b005ab`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `git rev-parse "refs/tags/v0.37.0^{commit}"` and confirm exact protected promotion #75 and the annotated pre-alpha component releases; PHP primary Git tag 0.13.0 is separate from deferred numeric alias.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=b72554881b4195fcd31a447a7d772cb56bccf6d9 --tag=v0.37.0` twice, confirming byte idempotence and matching component versions without changes to manifests.
- Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify Git recorder preserves stored npm0.15.1 receipt and all historic receipt data.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against ledger-only content.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":316000,"agent":"gpt-6.2-sol","at":"2026-12-20T16:55:22.875Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-ddfebfde-all-G15/reconcile-0-37-protected-git-release","wallMs":316000}
