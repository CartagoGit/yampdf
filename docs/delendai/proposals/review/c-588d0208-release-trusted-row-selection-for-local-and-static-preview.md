---
id: c-588d0208
title: "Release trusted row selection for local and static Preview"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T01:41:05.257Z
---

# c-588d0208 — Release trusted row selection for local and static Preview

## goal

Publish a synchronized Preview, docs and MCP release for selected row projection and verified print and export behavior.

## why

The current Pages release cannot preview a single edited row from a bundled dataset or export the same result.

## non-goals

- Do not change SDK versions, publish SDK packages or advance lifecycle stage.

## slices

- global_gate: none

### S1 — Generate and qualify the next numeric alpha release
- **Status**: review
- **DependsOn**: [c-da5f2c4b, f-a008a146, v-68622de0, x-92e1c857]
- **Files**: `CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use only Release Engine output. Verify the numeric plan twice, preserve installed SDK identities, require exact certified promotion and automatic Pages handoff.
- acceptance:
  - "Run `bun run validate` after two identical preparations and verify compatibility, unchanged SDK versions and the alpha distribution gate."
  - "Run `bun test tools/scripts/release/engine/tests` with the generated versions."
- shipped-in: `e4cb1540ad85`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` after two identical preparations and verify compatibility, unchanged SDK versions and the alpha distribution gate.
- Run `bun test tools/scripts/release/engine/tests` with the generated versions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":206497,"agent":"gpt-6.3-astra","at":"2026-12-31T01:41:08.333Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-588d0208-all/rows-release","wallMs":206497}
