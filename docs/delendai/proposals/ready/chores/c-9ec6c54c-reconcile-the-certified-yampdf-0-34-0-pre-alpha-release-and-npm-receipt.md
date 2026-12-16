---
id: c-9ec6c54c
title: "Reconcile the certified YamPdf 0.34.0 pre-alpha release and npm receipt"
kind: chore
status: ready
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T04:52:31.705Z
---

# c-9ec6c54c — Reconcile the certified YamPdf 0.34.0 pre-alpha release and npm receipt

## goal

Rehydrate develop from its protected v0.34.0 main merge and record the exact Git release and verified npm 0.14.1 OIDC receipt.

## why

Protected promotion #62 merged exact reviewed candidate e421d5c46 at 708294a913d71109396d6e19841032686a51b717. The release stays in pre-alpha and the ledger must preserve all previous public receipts.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Record the protected v0.34.0 release and verified pre-alpha npm receipt
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join exact validated main in the owned unit and use the Release Engine for Git and npm receipts. Retain all historical releases, and verify latest and prealpha select 0.14.1 from the successful matching OIDC attempt.
- acceptance:
  - "Run `bun run release:plan --json` and verify the exact public v0.34.0 tag points to the protected main merge and supplies its certified component baseline."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.34.0^{commit}") --tag=v0.34.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including the language-specific prerelease tags and unchanged app versions."
  - "Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests."
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.34.0 ts/v0.14.1 <certified-run> <attempt>` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence. Verify the latest and prealpha tags select 0.14.1 and retain the prior alpha receipt."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt."

## acceptance

- Run `bun run release:plan --json` and verify the exact public v0.34.0 tag points to the protected main merge and supplies its certified component baseline.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=$(git rev-parse "refs/tags/v0.34.0^{commit}") --tag=v0.34.0` twice, comparing ledger bytes. Preserve earlier publications and verify every component Git version, including the language-specific prerelease tags and unchanged app versions.
- Run `bun run validate` and exercise rehydration from the exact validated main commit without changing product version manifests.
- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.34.0 ts/v0.14.1 <certified-run> <attempt>` using the exact successful current OIDC run to confirm digest, public lifecycle tags and corresponding release archive. Repeat to prove byte-idempotence. Verify the latest and prealpha tags select 0.14.1 and retain the prior alpha receipt.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` before handing off the immutable receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T04:52:38.942Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-9ec6c54c-all/work"}
