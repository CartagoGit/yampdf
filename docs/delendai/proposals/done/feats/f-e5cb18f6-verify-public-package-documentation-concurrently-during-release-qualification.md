---
id: f-e5cb18f6
title: "Verify public package documentation concurrently during release qualification"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T07:34:40.088Z
shipped-in:
  - "c1d37c70b13c051396737f0fa85603b18f206b94"
---

# f-e5cb18f6 — Verify public package documentation concurrently during release qualification

## goal

Shorten live distribution qualification by overlapping two independent registry documentation checks and rejecting missing mandatory candidate inputs before consumer jobs start.

## why

Release admission currently awaits each public documentation archive serially, potentially accumulating each registry timeout. Python and Java consumer proof also discovers a missing required prepared artifact only after earlier independent lanes may already have run.

## non-goals

- Skipping public install, documentation, identity or provenance checks; accepting externally supplied reports for admission; increasing Docker consumer concurrency; publishing packages.

## slices

- global_gate: none

### S1 — Bound and isolate concurrent documentation checks and preflight package inputs
- **Status**: done
- **Files**: `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` with deterministic evidence of two active observers, stable result order, independent temporary extraction and cleanup after failures, and mandatory candidate preflight before running consumers."
  - "Run `bun run typecheck` and `bun run validate`. Keep the exact existing live admission checks, digest matching and matrix semantics."
- shipped-in: `d372f5a19c14`
- ledger: {"activeMs":125478,"agent":"gpt-6.2-sol","at":"2026-12-29T07:40:46.478Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e5cb18f6-S1/verify-public-package-documentation-concurrently","wallMs":125478}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts @58f540c
- review-log: approved by gpt-6-luna — verified at c1d37c70b13c, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) In the claimed review unit, the exact suite passed 6/6 and 25 assertions. The overlap test deterministically measured two active observers, three unique tempor… (2) In the claimed review unit, bun run typecheck exited 0 and bun run validate passed. Existing `checkRecordedPublicDistribution` still verifies exact release/led…

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` with deterministic evidence of two active observers, stable result order, independent temporary extraction and cleanup after failures, and mandatory candidate preflight before running consumers.
- Run `bun run typecheck` and `bun run validate`. Keep the exact existing live admission checks, digest matching and matrix semantics.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T07:34:51.657Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-e5cb18f6-all/work"}
