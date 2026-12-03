---
id: d-db425794
title: "README status reflects S9 preview inspector and v0.4.0"
kind: docs
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T09:30:46.482Z
last-transition-id: d88483c8-e76f-4eb8-9e2c-8b0b359c311d
last-correlation-id: d88483c8-e76f-4eb8-9e2c-8b0b359c311d
last-transition-from: in-progress
last-transition-at: 2026-12-03T09:32:49.721Z
shipped-in:
  - "a90a6809e534"
---

# d-db425794 — README status reflects S9 preview inspector and v0.4.0

## goal

Update the README status block from S0-S8 to S0-S9 (preview inspector landed), mention the localhost preview tool and 125 tests, keeping the honest pre-alpha framing.

## why

S9 landed and v0.4.0 released after the README was last updated in S8; the status block must not lag the shipped surface.

## non-goals

- No change to product claims or support matrix

## slices

- global_gate: none

### S1 — README status block S0-S9 + preview mention
- **Status**: done
- **Files**: `README.md`
- **Gate**: none
- **Decisions**: keep pre-alpha honesty; link docs/planning/07-preview.md
- acceptance:
  - "`bun run validate` exits 0; README status says S0-S9, mentions the preview inspector launch command and 125 tests"
- shipped-in: `a90a6809e534`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at a90a6809e534, validate exit 0 and tests 125/125 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g2: validate PASS; README status block reads 'roadmap S0–S9 landed, v0.4.0', includes 'bun tools/scripts/preview/preview.script… — status block no longer lags the shipped surface

## acceptance

- `bun run validate` exits 0; README status says S0-S9, mentions the preview inspector launch command and 125 tests
