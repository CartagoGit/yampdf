---
id: f-e5cb18f6
title: "Verify public package documentation concurrently during release qualification"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T07:34:40.088Z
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
- **Status**: review
- **Files**: `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` with deterministic evidence of two active observers, stable result order, independent temporary extraction and cleanup after failures, and mandatory candidate preflight before running consumers."
  - "Run `bun run typecheck` and `bun run validate`. Keep the exact existing live admission checks, digest matching and matrix semantics."
- shipped-in: `d372f5a19c14`
- ledger: {"activeMs":125478,"agent":"gpt-6.2-sol","at":"2026-12-29T07:40:46.478Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e5cb18f6-S1/verify-public-package-documentation-concurrently","wallMs":125478}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts @58f540c

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` with deterministic evidence of two active observers, stable result order, independent temporary extraction and cleanup after failures, and mandatory candidate preflight before running consumers.
- Run `bun run typecheck` and `bun run validate`. Keep the exact existing live admission checks, digest matching and matrix semantics.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T07:34:51.657Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-e5cb18f6-all/work"}
