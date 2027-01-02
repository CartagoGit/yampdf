---
id: c-c6458123
title: "Reconcile the protected YamPdf 0.35.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T05:52:22.137Z
shipped-in:
  - "edbed7c704fd"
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
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at edbed7c704fd, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 4/4: (1) v0.35.0 resolves to 9658cd395e1e996a4b87408d46f6f6272aaeeec8; checkpoint verifies protected PR 73 and all 11 annotated component prerelease tags and reciprocal… (2) exact recorder ran twice and produced identical SHA-256 e7cc825077e18319c3adddc8fef94936362050e608fc2d63df308c5158881eeb; candidate state remained unchanged, v… (3) npm dist-tags are alpha 0.14.0-alpha.1, latest/prealpha 0.14.2; ledger preserves published TS 0.14.2 and all 11 historical receipts (4) targeted recorder/docs tests 38/38 with 241 assertions; validate PASS — Independently reviewed exact Git-only ledger delivery edbed7c704fd. Verified release tag ancestry, final lastRelease and carried versions, preserved published npm 0.14.2 receipt, full 11-entry historical receipt map, and current npm dist-tags. Ran the Git recorder twice in review unit; both outputs had identical SHA-256 and exact candidate state was restored unchanged. Targeted tests passed 38/38 (241 assertions); validate passed. No npm ledger mutation or publication.

## acceptance

- Run `git rev-parse "refs/tags/v0.35.0^{commit}"` and confirm exact protected promotion #73 and the annotated pre-alpha component releases.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=9658cd395e1e996a4b87408d46f6f6272aaeeec8 --tag=v0.35.0` twice, confirming byte idempotence and matching component versions without changes to version manifests.
- Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify that the Git recorder preserves the prior stored npm 0.14.2 receipt and complete prior receipt history.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T05:52:31.334Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c6458123-all/work"}
