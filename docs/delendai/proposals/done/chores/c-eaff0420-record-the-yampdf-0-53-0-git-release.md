---
id: c-eaff0420
title: "Record the YamPdf 0.53.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T16:21:18.299Z
shipped-in:
  - "2b0863dfa654a2ef729224e3e47583eaf573a247"
---

# c-eaff0420 — Record the YamPdf 0.53.0 Git release

## goal

Import the certified main promotion and record the exact pre-alpha project release in the develop ledger.

## why

PR 98 merged the exact certified pre-alpha candidate, and the annotated v0.53.0 tag points to the main merge. Record the Git release and its Downloads version after promotion.

## non-goals

- Recording an unverified registry upload, deploying Pages, or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Record the certified project tag and rehydrate develop
- **Status**: done
- **DependsOn**: [c-c1ce02c4]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.53.0.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge. Record the Downloads release and preserve independently observed registry versions and receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=15b3aef7f05392c7539897291635561e9ac5ffe4 --tag=v0.53.0` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.53.0` to validate the ledger and the canonical release."
- shipped-in: `6db441f43fb7`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 2b0863dfa654, no gate to run; acceptance 2/2: (1) Ran the exact command twice in the review worktree; both resulting releases/state.json files had SHA-256 9ffecbf63c1ea959e6d7c27fa322dd07287173cf78b87796bbcfea… (2) bun run validate exited 0 with validate: PASS. gh release view v0.53.0 showed a published, non-draft pre-release targeting develop at https://github.com/Cartag… — Independent review of exact delivering merge 2b0863dfa654a2ef729224e3e47583eaf573a247. Replay was byte-identical; validate passed; the canonical v0.53.0 pre-alpha release is published. Gate is none, so testsPassing/testsTotal are both 0.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=15b3aef7f05392c7539897291635561e9ac5ffe4 --tag=v0.53.0` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.53.0` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":276000,"agent":"gpt-6.2-sol","at":"2026-12-28T16:21:26.612Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-eaff0420-all/record-v0-53-0","wallMs":276000}
