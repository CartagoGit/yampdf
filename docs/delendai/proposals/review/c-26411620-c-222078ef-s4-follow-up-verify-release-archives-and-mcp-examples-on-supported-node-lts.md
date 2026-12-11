---
id: c-26411620
title: "c-222078ef S4 follow-up: Verify release archives and MCP examples on supported Node LTS"
kind: chore
status: review
type: proposal
track: security
date: 2026-12-11
follows: c-222078ef S4
---

# c-26411620 — c-222078ef S4 follow-up: Verify release archives and MCP examples on supported Node LTS

## goal

Deliver c-222078ef S4, which was added while c-222078ef was in review:

- The exact extracted archive with `bun run smoke` verifies installed ESM/CJS and MCP examples on pinned Node 24 LTS, the existing Node 18 npm compatibility smoke remains a separate PR gate, and `bun tools/scripts/ci/workflows.script.ts` passes.: S4 was added while c-222078ef was in review

## why

A proposal in review never returns to work: c-222078ef S4 is delegated here (follow-up), so the rest of c-222078ef is judged as delivered and this work is queued in ready.

## non-goals

- Reopening c-222078ef: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify release archives and MCP examples on supported Node LTS
- **Status**: pending
- **Files**: `new:.github/.node-lts-version`, `.github/workflows/nightly.yml`, `.github/workflows/release.yml`, `tools/scripts/package/smoke-install.script.ts`, `apps/yampdf-mcp/tests/archive-smoke.helper.ts`, `package.json`, `README.md`, `docs/planning/support-matrix.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The exact extracted archive with `bun run smoke` verifies installed ESM/CJS and MCP examples on pinned Node 24 LTS, the existing Node 18 npm compatibility smoke remains a separate PR gate, and `bun tools/scripts/ci/workflows.script.ts` passes. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":31639,"agent":"gpt-6.2-sol","at":"2026-12-11T16:08:07.639Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-26411620-S1/verify-packages-with-node-24-lts","wallMs":31639}
- shipped-in: `49e244b84e45`

## acceptance

- The exact extracted archive with `bun run smoke` verifies installed ESM/CJS and MCP examples on pinned Node 24 LTS, the existing Node 18 npm compatibility smoke remains a separate PR gate, and `bun tools/scripts/ci/workflows.script.ts` passes.
