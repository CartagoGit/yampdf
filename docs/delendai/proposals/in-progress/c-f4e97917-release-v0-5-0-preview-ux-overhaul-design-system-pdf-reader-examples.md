---
id: c-f4e97917
title: "Release v0.5.0: preview UX overhaul (design system, PDF reader, examples)"
kind: chore
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T11:52:23.007Z
last-transition-id: 8967347c-8b44-4ec5-af81-e87a1d0c00f0
last-correlation-id: 8967347c-8b44-4ec5-af81-e87a1d0c00f0
last-transition-from: ready
last-transition-at: 2026-12-03T11:54:54.764Z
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
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with package.json version 0.5.0, a CHANGELOG.md v0.5.0 entry describing the preview UX overhaul, and README.md status reflecting v0.5.0 and 166 tests"
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun run validate` exits 0 with package.json version 0.5.0, a CHANGELOG.md v0.5.0 entry describing the preview UX overhaul, and README.md status reflecting v0.5.0 and 166 tests
