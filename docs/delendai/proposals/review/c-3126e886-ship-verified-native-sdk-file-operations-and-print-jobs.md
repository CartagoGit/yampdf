---
id: c-3126e886
title: "Ship verified native SDK file operations and print jobs"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.1
createdAt: 2026-12-31T05:41:24.600Z
---

# c-3126e886 — Ship verified native SDK file operations and print jobs

## goal

Ship the affected applications and MCP metadata with the numeric alpha release.

## why

The SDK gallery now runs 116 programs with their matching results and setup instructions.

## non-goals

- Do not change lifecycle, hand-edit versions, deploy production or upload packages directly.

## slices

- global_gate: none

### S1 — Prepare and validate the numeric alpha release with the Release Engine
- **Status**: review
- **DependsOn**: [f-e36e2112]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `new:docs/delendai/evidence/sdk-gallery-0.77.0.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Generate twice and compare bytes. Require the exact component plan and compatibility gate before submission.
- acceptance:
  - "Run `bun run release:plan --json` and verify zero blockers and the exact changed components."
  - "Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing."
- shipped-in: `15060d2dc797`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run release:plan --json` and verify zero blockers and the exact changed components.
- Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":142118,"agent":"gpt-6.3-astra","at":"2026-12-31T05:41:28.651Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-3126e886-all/operations-release","wallMs":142118}
