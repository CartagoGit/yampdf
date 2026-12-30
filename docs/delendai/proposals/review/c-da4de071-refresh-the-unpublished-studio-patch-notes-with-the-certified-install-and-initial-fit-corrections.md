---
id: c-da4de071
title: "Refresh the unpublished studio patch notes with the certified install and initial fit corrections"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:25:06.224Z
---

# c-da4de071 — Refresh the unpublished studio patch notes with the certified install and initial fit corrections

## goal

Regenerate the existing release draft from the integrated viewer and distribution changes, keeping the planned numeric versions.

## why

The first hosted run found the install tabs disappeared for components ahead of the registry. The candidate must include the CLI fit and documentation fixes and their release notes.

## non-goals

- Do not move any existing tag or overwrite public receipts.

## slices

- global_gate: none

### S1 — Regenerate notes and verify the same versions and a repeatable preparation
- **Status**: review
- **DependsOn**: [c-38c0829c, x-e9d175e5, x-8231d78f]
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Recompute the Release Engine plan after both fixes and compare the complete component map before preparing twice.
- acceptance:
  - "Run `bun run validate` and verify matching SHA-256 for both preparations and the exact hosted run."
- shipped-in: `77c022955dff`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify matching SHA-256 for both preparations and the exact hosted run.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":106645,"agent":"gpt-6.3-astra","at":"2026-12-30T21:25:12.853Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-da4de071-all/site-notes","wallMs":106645}
