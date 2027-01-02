---
id: c-99b2de29
title: "Record the YamPdf 0.51.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:22:40.116Z
shipped-in:
  - "c9122ee1b34b69ed8f2e7cb8ba9936b237e240d2"
---

# c-99b2de29 — Record the YamPdf 0.51.0 Git release

## goal

Import the certified main promotion and record the exact pre-alpha project release in the develop ledger.

## why

PR 96 merged the certified candidate and the annotated v0.51.0 tag points to its main merge. No independent SDK or app version changed. Pair the recorded ledger with the tagged Docs source and preserve existing public registry receipts.

## non-goals

- Publishing to a package registry, deploying Pages, or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Record the certified project tag and rehydrate develop
- **Status**: done
- **DependsOn**: [c-83b59137]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.51.0.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge in the owned slice. Verify the existing registry receipts and independent component versions are byte-identical across the Git-only release record.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=d0028818bf7e16f94eac61f2e192e09f3a7fe780 --tag=v0.51.0` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.51.0` to validate the ledger and the canonical release."
- shipped-in: `50071f53d7ff`
- ledger: {"activeMs":319976,"agent":"gpt-6.2-sol","at":"2026-12-28T13:26:09.976Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-99b2de29-S1/record-the-yampdf-0-51-0-git-release","wallMs":319976}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c9122ee1b34b, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Repeated release recording produced identical ledger SHA256 8a9b584dbe1f14ed5b7a1f320bf219d2fa92e3a3e3f3933e2937589356a1598d. (2) Ledger validation passed and hosted canonical release v0.51.0 targets develop at revision d0028818bf7e16f94eac61f2e192e09f3a7fe780. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: Isolated historical record ran twice, both byte-identical to shipped ledger, main and GitHub release verified, original validate passed.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=d0028818bf7e16f94eac61f2e192e09f3a7fe780 --tag=v0.51.0` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.51.0` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T13:22:46.224Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-99b2de29-all/record-v0-51-0"}
