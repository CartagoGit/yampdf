---
id: c-489ae27a
title: "Record the YamPdf 0.54.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T19:02:12.658Z
shipped-in:
  - "c1da406cccdb3e307ba6921c6ab74889cf9a5714"
---

# c-489ae27a — Record the YamPdf 0.54.0 Git release

## goal

Import the certified main promotion and record the exact pre-alpha project release in the develop ledger.

## why

PR 100 merged the exact certified pre-alpha candidate. Record the project and Benchmarks component tags after the release helper verifies and publishes them.

## non-goals

- Recording an unverified registry upload, deploying Pages, or changing the lifecycle stage.

## slices

- global_gate: none

### S1 — Record the certified project tag and rehydrate develop
- **Status**: done
- **DependsOn**: [c-45dcd5bd]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.54.0.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge. Record the Benchmarks 0.1.9 Git release and preserve independently observed registry versions and receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=5b86e1dd6dbac76a6ae5f5e97605786ac88d9aed --tag=v0.54.0` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.54.0` to validate the ledger and the canonical release."
- shipped-in: `9316b1f24977`
- ledger: {"activeMs":233193,"agent":"gpt-6.2-sol","at":"2026-12-28T19:05:10.193Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-489ae27a-S1/record-the-yampdf-0-54-0-git-release","wallMs":233193}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c1da406cccdb, no gate to run; acceptance 2/2: (1) At exact delivery merge c1da406cccdb3e307ba6921c6ab74889cf9a5714, I ran the exact record command twice inside the isolated review worktree. `releases/state.jso… (2) `bun run validate` passed on the exact landing. Read-only `gh release view v0.54.0` reports a published, non-draft pre-release for tag v0.54.0; the ledger and … — Independent review of exact code landing c1da406cccdb3e307ba6921c6ab74889cf9a5714 (implementation commit 9316b1f249778b323be8212c9c1bb4873db0956c). Replayed record twice in the isolated review unit; ledger bytes remained identical. Verified both annotated tags and exact main target, matching tree witnesses across certified candidate/test merge/main, unchanged registry evidence snapshots, and successful validate/GitHub release reads. No registry writes.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=5b86e1dd6dbac76a6ae5f5e97605786ac88d9aed --tag=v0.54.0` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.54.0` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T19:02:18.188Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-489ae27a-all/record-0-54-0"}
