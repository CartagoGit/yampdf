---
id: d-db425794
title: "README status reflects S9 preview inspector and v0.4.0"
kind: docs
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T09:30:46.482Z
last-transition-id: 8cc2d759-f57e-480b-ac1c-d5531817c835
last-correlation-id: 8cc2d759-f57e-480b-ac1c-d5531817c835
last-transition-from: ready
last-transition-at: 2026-12-03T09:31:29.051Z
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
- **Status**: pending
- **Files**: `README.md`
- **Gate**: none
- **Decisions**: keep pre-alpha honesty; link docs/planning/07-preview.md
- acceptance:
  - "`bun run validate` exits 0; README status says S0-S9, mentions the preview inspector launch command and 125 tests"

## acceptance

- `bun run validate` exits 0; README status says S0-S9, mentions the preview inspector launch command and 125 tests
