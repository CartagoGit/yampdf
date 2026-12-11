---
id: x-c7d947f2
title: "Repair historical component changelog links after the product move"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T08:11:09.511Z
---

# x-c7d947f2 — Repair historical component changelog links after the product move

## goal

Every component changelog link in the current root changelog resolves to the retained history under the active product directory.

## why

The move preserved the component changelog contents. The root changelog still points eight older entries at paths removed by the move.

## non-goals

- Immutable Git tags and historical release wording remain preserved.

## slices

- global_gate: none

### S1 — Update historical component changelog targets
- **Status**: pending
- **Files**: `CHANGELOG.md`
- **Gate**: lint
- **Decisions**: Keep the version text and replace the old paths with the active relative paths to the same component histories.
- acceptance:
  - "`bun run validate` passes."
  - "`git diff --check` passes and all relative component changelog targets exist at this revision."
- ledger: {"activeMs":315265,"agent":"gpt-6.2-sol","at":"2026-12-11T08:20:19.265Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c7d947f2-S1/repair-historical-component-changelog-links","wallMs":315265}
- shipped-in: `f211e103e72f`

## acceptance

- `bun run validate` passes.
- `git diff --check` passes and all relative component changelog targets exist at this revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T08:11:15.311Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c7d947f2-all/repair-historical-component-changelog-links"}
