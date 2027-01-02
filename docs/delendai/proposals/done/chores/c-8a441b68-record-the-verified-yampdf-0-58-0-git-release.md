---
id: c-8a441b68
title: "Record the verified YamPdf 0.58.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T05:04:07.156Z
shipped-in:
  - "a06fdc4d9f5cbb522317f7ceaed1ee391f70e6ba"
---

# c-8a441b68 — Record the verified YamPdf 0.58.0 Git release

## goal

Reconcile develop from the exact published pre-alpha project tag and preserve the independent distribution evidence.

## why

Promotion 109 merged the certified independent release changes to f3a0a02101228b2ad680f090533d1666b640731b. GitHub now exposes the v0.58.0 release and its component tags. npm OIDC has been dispatched separately, so the Git release ledger can be reconciled while the public package proof is pending.

## non-goals

- Dispatching another registry workflow, changing immutable tags or component versions, or recording a public npm receipt before the exact public consumer proof.

## slices

- global_gate: none

### S1 — Record and verify the exact tagged promotion
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.58.0.md`
- **Gate**: type
- **Decisions**: Include exact certified main ancestry within the isolated unit. Run the existing Release Engine recorder against the published tag, retaining its npm-only scope and unchanged previous registry receipts. The evidence document must point to the exact Git release, protected promotion and in-progress npm workflow.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.58.0 --revision=f3a0a02101228b2ad680f090533d1666b640731b` twice and compare the resulting ledger bytes. Verify all previous public receipts and versions are unchanged."
  - "Run `gh release view v0.58.0`, `bun run validate` and `git diff --check`. Confirm exact main ancestry, reciprocal component release links and independently versioned Git tags. Confirm unauthorized registry aliases remain deferred."
- shipped-in: `a06fdc4d9f5c`
- ledger: {"activeMs":455359,"agent":"gpt-6.2-sol","at":"2026-12-29T05:09:24.359Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-8a441b68-S1/record-the-verified-yampdf-0-58-0-git-release","wallMs":455359}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at a06fdc4d9f5c, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact record command twice in the review worktree. Each recorded v0.58.0 at f3a0a021; SHA-256 after run one and run two was identical (0b6214705c3a14fb… (2) `gh release view v0.58.0` confirmed published prerelease release notes and the matrix at exact source f3a0a021. `bun run validate` passed and `git diff --check… — Independently reviewed exact candidate a06fdc4d9f5cbb522317f7ceaed1ee391f70e6ba. Both exact record runs succeeded and yielded identical state bytes. Verified the prerelease and all six component GitHub releases, reciprocal links, annotated tag objects resolving to main commit f3a0a02101228b2ad680f090533d1666b640731b, unchanged public receipts/history, deferred unauthorized aliases, validate and diff-check; release-publication specs passed 14/14. No registry action was run.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.58.0 --revision=f3a0a02101228b2ad680f090533d1666b640731b` twice and compare the resulting ledger bytes. Verify all previous public receipts and versions are unchanged.
- Run `gh release view v0.58.0`, `bun run validate` and `git diff --check`. Confirm exact main ancestry, reciprocal component release links and independently versioned Git tags. Confirm unauthorized registry aliases remain deferred.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T05:04:12.933Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-8a441b68-all/work"}
