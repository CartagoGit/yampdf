---
id: x-16d6853d
title: "Bound the top-level Benchmarks Studio attempt receipt"
kind: fix
status: review
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:43:16.161Z
---

# x-16d6853d — Bound the top-level Benchmarks Studio attempt receipt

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
- **Status**: review
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/tests/studio.spec.ts`
- **Gate**: type
- **Decisions**: Use one opened file handle for metadata validation and byte reads, enforce a small explicit maximum before JSON parsing, reject non-regular input, and keep ENOENT as a valid absent optional attempt.
- acceptance:
  - "`bun test apps/benchmarks/tests/studio.spec.ts --bail` proves valid and missing optional attempts work, over-limit attempts are rejected before parsing, and non-regular attempt paths are rejected using benign fixtures."
  - "`bun run validate` and `bun run typecheck` pass."
- criterion-evidence: 1 pass apps/benchmarks/tests/studio.spec.ts @ff7991e
- ledger: {"activeMs":464794,"agent":"gpt-6-luna","at":"2026-12-14T21:10:05.794Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-16d6853d-S1/bound-the-top-level-benchmarks-studio-attempt","wallMs":1248794}
- shipped-in: `de972fd086bb`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/benchmarks/tests/studio.spec.ts @ff7991e

## acceptance

- `bun test apps/benchmarks/tests/studio.spec.ts --bail` proves valid and missing optional attempts work, over-limit attempts are rejected before parsing, and non-regular attempt paths are rejected using benign fixtures.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:43:24.595Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-16d6853d-all-G2/work"}
