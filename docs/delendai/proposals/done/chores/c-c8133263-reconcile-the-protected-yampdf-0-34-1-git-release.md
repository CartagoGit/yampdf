---
id: c-c8133263
title: "Reconcile the protected YamPdf 0.34.1 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T06:20:19.859Z
shipped-in:
  - "fcf03822f49aa31f47c55a63b99333599c75155e"
---

# c-c8133263 — Reconcile the protected YamPdf 0.34.1 Git release

## goal

Rehydrate develop with protected promotion #63 and record the exact public pre-alpha release after verifying its tags and unchanged registry receipts.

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
  - "Run `git rev-parse "refs/tags/v0.34.1^{commit}"` and confirm exact protected promotion #63 and the annotated pre-alpha component releases."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=8705ebdee489fb72e529f4c33150d93e9e334fb7 --tag=v0.34.1` twice, confirming byte idempotence and matching component versions without changes to version manifests."
  - "Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify that the Git recorder preserves the prior stored npm 0.14.0 receipt and complete prior receipt history."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content."
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/record-npm.spec.ts @42d7406
- ledger: {"activeMs":467892,"agent":"gpt-6.2-sol","at":"2026-12-16T06:25:40.892Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c8133263-S1/reconcile-the-protected-yampdf-0-34-1-git","wallMs":467892}
- shipped-in: `f4cebde5f79a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/record-npm.spec.ts @42d7406
- review-log: approved by gpt-5.6-luna — verified at fcf03822f49a, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 4/4: (1) v0.34.1 and ts/v0.14.2 peel to 8705ebdee489fb72e529f4c33150d93e9e334fb7, the protected #63 main merge. (2) Both recorder runs produced identical releases/state.json SHA and matching 0.34.1 component versions. (3) npm remains latest/prealpha 0.14.0 and alpha 0.14.0-alpha.1; ledger retains the prior 0.14.0 receipt without writing a new npm receipt. (4) 38 tests passed, 0 failed, 241 expectations; validate PASS. — Genuine independent Luna review of exact delivery fcf03822f49aa31f47c55a63b99333599c75155e. Verified protected Git release, byte-idempotent recorder, preserved npm 0.14.0 history and all scoped gates; no npm publication.

## acceptance

- Run `git rev-parse "refs/tags/v0.34.1^{commit}"` and confirm exact protected promotion #63 and the annotated pre-alpha component releases.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=8705ebdee489fb72e529f4c33150d93e9e334fb7 --tag=v0.34.1` twice, confirming byte idempotence and matching component versions without changes to version manifests.
- Run `npm view yampdf dist-tags --json` to identify the public channel separately and verify that the Git recorder preserves the prior stored npm 0.14.0 receipt and complete prior receipt history.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T06:20:25.393Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c8133263-all/work"}
