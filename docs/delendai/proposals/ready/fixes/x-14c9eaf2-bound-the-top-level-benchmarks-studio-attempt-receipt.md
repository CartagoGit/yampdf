---
id: x-14c9eaf2
title: "Bound the top-level Benchmarks Studio attempt receipt"
kind: fix
status: ready
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:39:30.668Z
---

# x-14c9eaf2 — Bound the top-level Benchmarks Studio attempt receipt

## goal

Read the optional top-level benchmark attempt receipt through a size-bounded regular-file handle before parsing it in Benchmarks Studio.

## why

Studio currently reads attempt.json without a size or file-kind check. This file is separate from the verified manifest receipts, so malformed local or hosted artifact input can allocate unbounded memory before JSON/schema validation.

## non-goals

- Changing benchmark artifact schema, collection behavior, or lane receipts.
- Broad filesystem hardening outside the Studio top-level attempt marker.
- Treating a missing optional attempt marker as an error.

## slices

- global_gate: none

### S1 — Bound the optional Studio attempt receipt read
- **Status**: pending
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/tests/studio.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test apps/benchmarks/tests/studio.spec.ts --bail` proves a valid optional attempt is read, missing attempt remains valid, an over-limit attempt is rejected before parsing, and a non-regular attempt path is rejected using benign fixtures."
  - "`bun run validate` and `bun run typecheck` pass."

## acceptance

- `bun test apps/benchmarks/tests/studio.spec.ts --bail` proves a valid optional attempt is read, missing attempt remains valid, an over-limit attempt is rejected before parsing, and a non-regular attempt path is rejected using benign fixtures.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:39:38.829Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-14c9eaf2-all-G2/work"}
