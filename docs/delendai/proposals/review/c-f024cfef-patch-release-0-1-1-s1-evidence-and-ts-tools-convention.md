---
id: c-f024cfef
title: "Patch release 0.1.1: S1 evidence and TS tools convention"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T03:16:17.683Z
last-transition-id: 8a245ee5-15b6-4e88-8183-c8110f9f91ac
last-correlation-id: 8a245ee5-15b6-4e88-8183-c8110f9f91ac
last-transition-from: in-progress
last-transition-at: 2026-12-03T03:19:03.592Z
shipped-in:
  - "f6842d0"
---

# c-f024cfef — Patch release 0.1.1: S1 evidence and TS tools convention

## goal

Cut patch 0.1.1 through the mandatory release mechanism (validated PR develop->main, tag on main only, rehydrate develop) carrying the S1 lifecycle-wait evidence and the TypeScript+Bun tools migration.

## why

The owner authorized patches on main as convenient after the first minor; develop now holds two approved proposals (f-3df8408b, r-d41628ba) beyond v0.1.0 and the changelog/version must reflect them.

## non-goals

- No registry publishing
- No new product features beyond landed work

## slices

- global_gate: none

### S1 — Version 0.1.1 and changelog
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with version 0.1.1 declared"
- shipped-in: `32ad03b54713`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f6842d0, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran bun run validate in its worktree: PASS; package.json version 0.1.1; release executed end-to-end (PR#2 merged, tag v0.1.1 on main 32ad03b only, dev… — Independent APPROVE: patch release verified against real git state

## acceptance

- `bun run validate` exits 0 with version 0.1.1 declared
