---
id: x-17eb54c7
title: "Verify shared app styles participate in release fingerprints"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:30:52.613Z
---

# x-17eb54c7 — Verify shared app styles participate in release fingerprints

## goal

Prove that a shared app-shell stylesheet change advances each consuming visual app Git version through the release planner.

## why

Release fingerprints must include shared Sass inputs for Preview, Docs, Downloads and Benchmarks so a common style change cannot ship under stale application versions.

## non-goals

- Changing UI or application styles.
- Changing releases/state.json or release versions.
- Changing fingerprint implementation unless the regression test proves a gap.

## slices

- global_gate: none

### S1 — S1
- **Status**: pending
- **Files**: `new:tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts` and verify one shared app-shell Sass edit plans Preview, Docs, Downloads and Benchmarks for app-version bumps."
  - "Run `git diff --check`."
- shipped-in: `36da57a2daa7`

## acceptance

- Run `bun test tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts` and verify one shared app-shell Sass edit plans Preview, Docs, Downloads and Benchmarks for app-version bumps.
- Run `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":292000,"agent":"gpt-6-luna","at":"2026-12-29T22:31:02.534Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-17eb54c7-all-G2/shared-app-style-fingerprints","wallMs":292000}
