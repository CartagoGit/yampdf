---
id: c-7faa2ed5
title: "Record the YamPdf 0.52.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T15:11:32.276Z
shipped-in:
  - "6c8cc8db9e87"
---

# c-7faa2ed5 — Record the YamPdf 0.52.0 Git release

## goal

Import the certified main promotion and record the exact pre-alpha project release in the develop ledger.

## why

PR 97 merged the exact certified pre-alpha candidate and the annotated v0.52.0 tag points to its main merge. Record the Git release while the protected npm workflow verifies and publishes the independent npm version.

## non-goals

- Recording an unverified registry upload, deploying Pages, or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Record the certified project tag and rehydrate develop
- **Status**: done
- **DependsOn**: [c-0739c87c]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.52.0.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge. Preserve observed independent registry versions and receipts until the npm publication gate and public install have been independently verified.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=930c0c8aa6f037129e071fd9f27c6decbb91e5e1 --tag=v0.52.0` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.52.0` to validate the ledger and the canonical release."
- shipped-in: `6c8cc8db9e87`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 6c8cc8db9e87, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Retained record-first and record-replay logs document two recorder runs; record-first-state.json SHA de84839d matches delivered 6c8cc8db9e87:releases/state.jso… (2) bun run validate passed in complete review tree; gh release view v0.52.0 succeeds and annotated tag peels to 930c0c8a; baseline tests 34/34 passed. — Exact original ledger bytes, replay log, tag and public release verified.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=930c0c8aa6f037129e071fd9f27c6decbb91e5e1 --tag=v0.52.0` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.52.0` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":333159,"agent":"gpt-6.2-sol","at":"2026-12-28T15:11:38.029Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-7faa2ed5-all/record-v0-52-0","wallMs":333159}
