---
id: c-f4e97917
title: "Release v0.5.0: preview UX overhaul (design system, PDF reader, examples)"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T11:52:23.007Z
last-transition-id: 33bc2d7d-421e-4c32-a5c7-f38589809d21
last-correlation-id: 33bc2d7d-421e-4c32-a5c7-f38589809d21
last-transition-from: review
last-transition-at: 2026-12-03T16:12:38.696Z
shipped-in:
  - "b66472fba388bfd7aab390faa514d025a613ad15"
---

# c-f4e97917 — Release v0.5.0: preview UX overhaul (design system, PDF reader, examples)

## goal

Cut v0.5.0 via the permanent release mechanism: version bump + changelog + README status, validated PR develop->main, tag on main only, rehydrate develop.

## why

The preview UX overhaul (f-bca4e5ec, 4 independently approved slices) is a user-visible feature set: new design system, PDF reader experience and richer examples gallery. Prior cadence cuts a minor release after each landed stage.

## non-goals

- No registry publication (owner-gated)
- No native runners
- No core/API changes

## slices

- global_gate: none

### S1 — Version bump, changelog and README status for v0.5.0
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`, `README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with package.json version 0.5.0, a CHANGELOG.md v0.5.0 entry describing the preview UX overhaul, and README.md status reflecting v0.5.0 and 166 tests"
- shipped-in: `63336a47a4c9`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at b66472fba388, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: validate exit 0 PASS; package.json 0.5.0; CHANGELOG [0.5.0] entry present; README v0.5.0 + 166 tests green — independently reproduced in review worktree

## acceptance

- `bun run validate` exits 0 with package.json version 0.5.0, a CHANGELOG.md v0.5.0 entry describing the preview UX overhaul, and README.md status reflecting v0.5.0 and 166 tests
