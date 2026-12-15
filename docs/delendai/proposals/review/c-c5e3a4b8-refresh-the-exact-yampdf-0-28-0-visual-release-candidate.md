---
id: c-c5e3a4b8
title: "Refresh the exact YamPdf 0.28.0 visual release candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T00:21:46.891Z
---

# c-c5e3a4b8 — Refresh the exact YamPdf 0.28.0 visual release candidate

## goal

Replay the release engine on the final coordinated visual candidate and verify an exact pre-alpha promotion with reciprocal project/component notes and the matching static Docs artifact.

## why

Hosted Docs certification for f766c413 recorded a real mobile Benchmark layout failure with artifact 49423986779 and fallback fonts. Its correction belongs to r-a063d1b3, which also moves all public application panels and actions onto the shared UI primitives. The prepared release must describe the final integrated changes and use a successful exact hosted certificate.

## non-goals

- Keep the existing lifecycle stage and registry authorization. Keep unrelated native and SDK changes outside this visual milestone.

## slices

- global_gate: none

### S1 — Regenerate deterministic notes from the final integrated UI revision
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the existing release engine with its published 0.27.0 baseline. Keep npm receipts intact, verify byte-identical repeated preparation and use the exact hosted PR and matching main Docs artifact before static deployment.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` reproduces an identical tracked delta and keeps the existing npm publication receipt."
  - "`bun test tools/scripts/release/engine/tests --bail` verifies deterministic notes and exact promotion guardrails."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `319c2619a9e9`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --json` reproduces an identical tracked delta and keeps the existing npm publication receipt.
- `bun test tools/scripts/release/engine/tests --bail` verifies deterministic notes and exact promotion guardrails.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1268632,"agent":"gpt-6-luna","at":"2026-12-15T00:21:55.063Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-c5e3a4b8-all-G2/refresh-ui-release-0-28-0","wallMs":4224569}
