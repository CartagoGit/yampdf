---
id: x-12239c10
title: "Bound certified registry dispatch history to its release"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:11:42.633Z
---

# x-12239c10 — Bound certified registry dispatch history to its release

## goal

Prevent a truncated workflow history from permitting a duplicate registry dispatch for the same certified component release.

## why

The generic registry dispatcher inspects only the latest 100 runs; an older attempt for the current tag can disappear from that window.

## non-goals

- Changing package upload behavior or registry authorization.
- Adding scheduled publication triggers.

## slices

- global_gate: none

### S1 — S1
- **Status**: review
- **DependsOn**: [x-1ebd2f9e]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` with a saturated unrelated workflow history and verify exact-main release history still detects duplicate and active runs."
  - "Run `git diff --check`."
- shipped-in: `6cd79c961761`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` with a saturated unrelated workflow history and verify exact-main release history still detects duplicate and active runs.
- Run `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":273599,"agent":"gpt-6-luna","at":"2026-12-29T21:11:56.176Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-12239c10-all-G3/bounded-publisher-history","wallMs":273599}
