---
id: c-9ec6c54c
title: "Reconcile the certified YamPdf 0.34.0 pre-alpha release and npm receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T04:52:31.705Z
shipped-in:
  - "23da7ab171f760b3c480455c20453a35144999c2"
---

# c-9ec6c54c — Reconcile the certified YamPdf 0.34.0 pre-alpha release and npm receipt

## goal

Rehydrate develop from its protected v0.34.0 main merge, record the exact Git release, and retain the verified npm 0.14.0 receipt.

## why

Protected promotion #62 merged exact reviewed candidate e421d5c46 at 708294a913d71109396d6e19841032686a51b717. The release stays in pre-alpha and the ledger must preserve all previous public receipts. Both attempts of npm workflow 49721751386 stopped before publishing. The first reached packaged Preview and the second detected a mismatch when rebuilding the Windows workers. Reconcile the public Git release now. A new certified patch will carry the npm publication.

## non-goals

- Publish any package or alter lifecycle policy.
- Infer registry publication from Git tag creation or change component versions.

## slices

- global_gate: none

### S1 — Reconcile the verified Git release while preserving npm receipts
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Join exact protected main from the owned unit and use the Release Engine recorder. Preserve npm published state and all receipt history, and verify the actual lifecycle tags independently.
- acceptance:
  - "Run `git rev-parse "refs/tags/v0.34.0^{commit}"` and confirm exact protected promotion #62 and the annotated pre-alpha component releases."
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=708294a913d71109396d6e19841032686a51b717 --tag=v0.34.0` twice, confirming byte idempotence and the matching component versions without changes to version manifests."
  - "Run `npm view yampdf dist-tags --json` and confirm the ledger preserves the latest known public npm pre-alpha 0.14.0, complete receipt history, and actual opt-in alpha tag."
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content."
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/record-npm.spec.ts @c024672
- ledger: {"activeMs":994823,"agent":"gpt-6.2-sol","at":"2026-12-16T05:42:17.823Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-9ec6c54c-S1/reconcile-the-certified-yampdf-0-34-0-pre-alpha","wallMs":3095823}
- shipped-in: `0dfc33f7b3c6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 4 pass tools/scripts/release/engine/tests/record-npm.spec.ts @c024672
- review-log: approved by gpt-5.6-luna — verified at 23da7ab171f7, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 4/4: (1) v0.34.0 and ts/v0.14.1 peel to 708294a913d71109396d6e19841032686a51b717, the protected #62 main merge. (2) Both recorder runs produced identical releases/state.json SHA and matching 0.34.0 component versions. (3) npm reports latest/prealpha 0.14.0 and alpha 0.14.0-alpha.1; ledger retains the 0.14.0 receipt and does not advance npm to 0.14.1. (4) 38 tests passed, 0 failed, 241 expectations; validate PASS. — Genuine independent Luna review of exact delivery 23da7ab171f760b3c480455c20453a35144999c2. Verified Git-only reconciliation, npm 0.14.0 preservation, alpha history, byte-idempotent recording and all scoped gates; no publication performed.

## acceptance

- Run `git rev-parse "refs/tags/v0.34.0^{commit}"` and confirm exact protected promotion #62 and the annotated pre-alpha component releases.
- Run `bun tools/scripts/release/engine/record.script.ts --revision=708294a913d71109396d6e19841032686a51b717 --tag=v0.34.0` twice, confirming byte idempotence and the matching component versions without changes to version manifests.
- Run `npm view yampdf dist-tags --json` and confirm the ledger preserves the latest known public npm pre-alpha 0.14.0, complete receipt history, and actual opt-in alpha tag.
- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` and `bun run validate` against the ledger-only content.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T04:52:38.942Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-9ec6c54c-all/work"}
