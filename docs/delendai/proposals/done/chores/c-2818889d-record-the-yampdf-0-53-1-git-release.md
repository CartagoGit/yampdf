---
id: c-2818889d
title: "Record the YamPdf 0.53.1 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T17:31:27.823Z
shipped-in:
  - "4fa2abb67def216ead69a479cc63a234c59a3621"
---

# c-2818889d — Record the YamPdf 0.53.1 Git release

## goal

Import the certified main promotion and record the exact pre-alpha project release in the develop ledger.

## why

PR 99 merged the exact certified pre-alpha candidate, and the annotated v0.53.1 tag points to the main merge. Record the Git release and its Downloads version after promotion.

## non-goals

- Recording an unverified registry upload, deploying Pages, or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Record the certified project tag and rehydrate develop
- **Status**: done
- **DependsOn**: [c-ba215c60]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.53.1.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge. Record the Downloads release and preserve independently observed registry versions and receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=529cc12ec8f4bd2d85f849c3bbe4c533a0170088 --tag=v0.53.1` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.53.1` to validate the ledger and the canonical release."
- shipped-in: `2cbb4d3b7cb3`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 4fa2abb67def, no gate to run; acceptance 2/2: (1) Ran the exact command twice in the owned review worktree; releases/state.json SHA-256 remained 706449d6094bcc986f39a5a0b2b7c977f74492dc47e4a2eea5c1647d6cd89e13… (2) bun run validate passed. gh release view v0.53.1 reports the published non-draft pre-alpha release, and its body names source commit 529cc12ec8f4bd2d85f849c3bb… — Independent review: the recorder is a local idempotent ledger operation, not a publication action. Two exact recordings left the ledger hash unchanged; validation passes and GitHub reports the canonical published v0.53.1 prerelease at source commit 529cc12.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=529cc12ec8f4bd2d85f849c3bbe4c533a0170088 --tag=v0.53.1` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.53.1` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T17:31:37.924Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2818889d-all/record-v0-53-1"}
