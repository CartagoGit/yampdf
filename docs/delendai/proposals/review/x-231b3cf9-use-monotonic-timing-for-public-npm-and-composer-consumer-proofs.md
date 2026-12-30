---
id: x-231b3cf9
title: "Use monotonic timing for public npm and Composer consumer proofs"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:38:23.704Z
---

# x-231b3cf9 — Use monotonic timing for public npm and Composer consumer proofs

## goal

Measure installation, cold render, warm render and npm readiness using monotonic integer milliseconds.

## why

A wall clock adjustment produced a negative warm duration even though rendering and validation succeeded.

## non-goals

- Changing UTC audit timestamps, receipt schemas, registry contents or publication workflows.

## slices

- global_gate: none

### S1 — Use monotonic timing and exercise wall clock rollback offline
- **Status**: review
- **Files**: `tools/scripts/package/public-consumer-proof.script.ts`, `tools/scripts/package/public-consumer-proof.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/package/public-consumer-proof.spec.ts` with simulated wall clock rollback and bounded integer npm probe timeouts."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `e259a75392d3`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-consumer-proof.spec.ts` with simulated wall clock rollback and bounded integer npm probe timeouts.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":67000,"agent":"gpt-6.2-sol","at":"2026-12-30T22:38:27.412Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-231b3cf9-all/public-consumer-clock","wallMs":712000}
