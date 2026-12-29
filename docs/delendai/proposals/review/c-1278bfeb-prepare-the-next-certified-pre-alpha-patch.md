---
id: c-1278bfeb
title: "Prepare the next certified pre-alpha patch"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:18:03.303Z
---

# c-1278bfeb — Prepare the next certified pre-alpha patch

## goal

Mechanically prepare the next pre-alpha product patch after the Preview timeout diagnostic and registry pipeline corrections are integrated.

## why

The then-current registry workflows stopped before uploading, while the certified product and earlier public versions remain usable. A normal certified product patch carries the workflow corrections to main. Each unchanged binding retains its own version and release identity.

## non-goals

- Advancing the alpha stage before the public matrix is complete, creating duplicate versions for unchanged packages, or issuing any registry write from this preparation worktree.

## slices

- global_gate: none

### S1 — Generate the exact release candidate metadata and changelogs
- **Status**: pending
- **Files**: `package.json`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `releases/state.json`, `releases/compatibility.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` and verify the mechanical plan retains pre-alpha and changes only the intended product and Preview versions."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts`, `bun run validate` and `bun run typecheck`. Check the generated manifest, ledger and changelog are reproducible."
- shipped-in: `d8982dd56720`
- ledger: {"activeMs":147205,"agent":"gpt-6.2-sol","at":"2026-12-29T00:35:05.205Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-1278bfeb-S1/prepare-the-next-certified-pre-alpha-patch","wallMs":147205}

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` and verify the mechanical plan retains pre-alpha and changes only the intended product and Preview versions.
- Run `bun tools/scripts/release/engine/prepare.script.ts`, `bun run validate` and `bun run typecheck`. Check the generated manifest, ledger and changelog are reproducible.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T00:18:11.193Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-1278bfeb-all-G15/prepare-next-prealpha-patch"}
