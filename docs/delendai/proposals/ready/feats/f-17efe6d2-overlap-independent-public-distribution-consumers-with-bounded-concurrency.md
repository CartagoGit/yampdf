---
id: f-17efe6d2
title: "Overlap independent public distribution consumers with bounded concurrency"
kind: feat
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:25:07.722Z
---

# f-17efe6d2 — Overlap independent public distribution consumers with bounded concurrency

## goal

Shorten alpha and production distribution qualification by running two independent ordinary SDK consumers at once.

## why

The live distribution matrix serializes every install and two-phase render before documentation checks begin. The pinned release already fixes the exact identities. Overlap isolated consumers while preserving a bounded resource budget, ordered reports, and the shared native archive proof.

## non-goals

- No publication, admission bypass, report format change, or reuse of unverified local reports.

## slices

- global_gate: none

### S1 — Bound overlapping matrix consumers and preserve deterministic evidence
- **Status**: pending
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Use two concurrent isolated worker-thread lane attempts so synchronous toolbox commands do not block dispatch. Preserve plan order, exact proof checks, native C/C++ attempt sharing and guaranteed cleanup.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts`; prove concurrent independent lanes, a maximum of two in flight, ordered outcomes after failures, one shared native attempt and cleanup."
  - "Run `bun run typecheck` and `bun run validate`; retain existing exact public receipt and report check behavior."

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts`; prove concurrent independent lanes, a maximum of two in flight, ordered outcomes after failures, one shared native attempt and cleanup.
- Run `bun run typecheck` and `bun run validate`; retain existing exact public receipt and report check behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:25:16.340Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-17efe6d2-all/public-consumer-concurrency"}
