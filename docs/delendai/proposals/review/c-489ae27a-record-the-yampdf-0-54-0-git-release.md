---
id: c-489ae27a
title: "Record the YamPdf 0.54.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T19:02:12.658Z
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
- **Status**: review
- **DependsOn**: [c-45dcd5bd]
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.54.0.md`
- **Gate**: none
- **Decisions**: Import the exact certified main merge. Record the Benchmarks 0.1.9 Git release and preserve independently observed registry versions and receipts.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=5b86e1dd6dbac76a6ae5f5e97605786ac88d9aed --tag=v0.54.0` twice and compare the resulting ledger bytes."
  - "Run `bun run validate` and `gh release view v0.54.0` to validate the ledger and the canonical release."
- shipped-in: `9316b1f24977`
- ledger: {"activeMs":233193,"agent":"gpt-6.2-sol","at":"2026-12-28T19:05:10.193Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-489ae27a-S1/record-the-yampdf-0-54-0-git-release","wallMs":233193}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=5b86e1dd6dbac76a6ae5f5e97605786ac88d9aed --tag=v0.54.0` twice and compare the resulting ledger bytes.
- Run `bun run validate` and `gh release view v0.54.0` to validate the ledger and the canonical release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T19:02:18.188Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-489ae27a-all/record-0-54-0"}
