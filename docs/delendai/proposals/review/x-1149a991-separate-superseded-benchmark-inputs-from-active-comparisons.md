---
id: x-1149a991
title: "Separate superseded benchmark inputs from active comparisons"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:50:27.562Z
---

# x-1149a991 — Separate superseded benchmark inputs from active comparisons

## goal

Show one latest current receipt per workload, pair and environment and retain older input revisions under history.

## why

After the font fixture update the verified manifest correctly keeps 32 input slots, but Studio presents both revisions as identical current choices.

## non-goals

- Never merge timing samples or rewrite evidence.

## slices

- global_gate: none

### S1 — Choose the current presentation independently from artifact identity
- **Status**: review
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/tests/studio.spec.ts`
- **Gate**: type
- **Decisions**: Keep distinct languages, participants, profiles and platforms. Preserve historical links. Check current and previous hosted evidence.
- acceptance:
  - "Run `bun run validate` and the benchmark projection and Chromium tests with the hosted artifact."
- shipped-in: `4b5b210ccb4a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and the benchmark projection and Chromium tests with the hosted artifact.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":251447,"agent":"gpt-6.3-astra","at":"2026-12-29T23:50:34.682Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1149a991-all/comparison-history","wallMs":1112447}
