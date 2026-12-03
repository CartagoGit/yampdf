---
id: x-8aa5f74a
title: "Fix brittle machine-name assertion in core/paths.spec.ts (reviewer follow-up from S6/S7)"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T07:28:47.039Z
last-transition-id: 43348709-0699-49f3-9684-88a7805992c2
last-correlation-id: 43348709-0699-49f3-9684-88a7805992c2
last-transition-from: in-progress
last-transition-at: 2026-12-03T07:30:15.835Z
shipped-in:
  - "af108c8c2d5b"
---

# x-8aa5f74a — Fix brittle machine-name assertion in core/paths.spec.ts (reviewer follow-up from S6/S7)

## goal

Replace the home-name assertion (endsWith('yampdf') || includes('qwen-4-max')) with a layout-based check (existsSync(join(home,'core/paths.ts'))) so the suite passes in ANY worktree, including reviewer units. Identified by claude-opus-4.5 in S6 review; product changes cannot ride verdict units, hence this separate fix.

## why

Reviewer full-suite run failed 1/97 solely on this machine-specific assertion; it is test brittleness, not a product defect, but it blocks independent reproduction in foreign worktrees.

## non-goals

- No change to paths.ts behavior

## slices

- global_gate: none

### S1 — Layout-based home assertion
- **Status**: done
- **Files**: `core/paths.spec.ts`
- **Gate**: none
- **Decisions**: assert existsSync(join(home,'core/paths.ts')) instead of name matching
- acceptance:
  - "`bun test core/paths.spec.ts` exits 0 in any worktree name; `bun test core/ bindings/ts` exits 0 overall"
- shipped-in: `af108c8c2d5b`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at af108c8c2d5b, validate exit 0 and tests 97/97 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree claude-opus-4.5-batch-all-g8 (the exact foreign-name case that failed 1/97 in S7 review): paths 4/4, FULL suite 97/97 0 fail, v… — this was the reviewer's own S6/S7 follow-up finding; verified fixed in the reviewer's own worktree

## acceptance

- `bun test core/paths.spec.ts` exits 0 in any worktree name; `bun test core/ bindings/ts` exits 0 overall
