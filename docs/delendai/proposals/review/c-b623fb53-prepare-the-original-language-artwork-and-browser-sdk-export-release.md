---
id: c-b623fb53
title: "Prepare the original language artwork and browser SDK export release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:55:35.892Z
---

# c-b623fb53 — Prepare the original language artwork and browser SDK export release

## goal

Ship verified full-color editor and SDK artwork, browser Sass compilation, SDK source export and PHP benchmarks in a numeric alpha release.

## why

The previous Pages release disabled Sass and omitted browser export choices. The CLI and Pages share the editor and its new artwork. Publish all affected applications together from the computed plan.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: review
- **DependsOn**: [f-19127985, f-6318f7f0, x-0e29ce98, x-12b2eadb, x-98943181, c-659e9656, c-3a7c0842, c-12cce3bd, c-c571ded6, c-b15199fc, c-b23f099e, c-a6ac5e3e]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `37a8dd0e961c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":464747,"agent":"gpt-6.3-astra","at":"2026-12-30T18:55:40.152Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-b623fb53-all/release-editor","wallMs":464747}
