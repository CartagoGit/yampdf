---
id: x-a1088acf
title: "x-127b63b9 S3 follow-up: Recover hot reload when a previously missing import becomes available"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
follows: x-127b63b9 S3
---

# x-a1088acf — x-127b63b9 S3 follow-up: Recover hot reload when a previously missing import becomes available

## goal

Deliver x-127b63b9 S3, which was added while x-127b63b9 was in review:

- `bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering.: S3 was added while x-127b63b9 was in review
- `bun run typecheck` and `bun run validate` pass.: S3 was added while x-127b63b9 was in review

## why

A proposal in review never returns to work: x-127b63b9 S3 is delegated here (follow-up), so the rest of x-127b63b9 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-127b63b9: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Recover hot reload when a previously missing import becomes available
- **Status**: review
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/hot-reload.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering. — proven by apps/preview/tests/hot-reload.spec.ts"
  - "`bun run typecheck` and `bun run validate` pass. — proven by apps/preview/tests/hot-reload.spec.ts"
- shipped-in: `71f4a473ee0e`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering.
- `bun run typecheck` and `bun run validate` pass.
