---
id: x-a1088acf
title: "x-127b63b9 S3 follow-up: Recover hot reload when a previously missing import becomes available"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
follows: x-127b63b9 S3
shipped-in:
  - "71f4a473ee0e"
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
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/hot-reload.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering. — proven by apps/preview/tests/hot-reload.spec.ts"
  - "`bun run typecheck` and `bun run validate` pass. — proven by apps/preview/tests/hot-reload.spec.ts"
- shipped-in: `71f4a473ee0e`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 71f4a473ee0e, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit (worker built locally, engine cache linked): 4 pass, 0 fail, 65 expect() calls, exit 0 (13.11s) — the suite starts … (2) bun run typecheck exit 0 (after reconciling workspace links with the sanctioned `bun install --frozen-lockfile` in the fresh worktree — the initial TS2307 prea… — Independent reviewer (implementer gpt-6.2-sol). The delegated x-127b63b9 S3 follow-up delivers the recovery path: hot reload recovers when a previously missing local import appears, without a second edit of its importer — the declared suite proves it end-to-end against the real bundler (4/4, exit 0), with typecheck and validate green. The apps/docs TS2307 errors seen on the first typecheck attempt were workspace-link provisioning in the fresh review worktree, resolved with bun install --frozen-lockfile and unrelated to the delivered files.

## acceptance

- `bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering.
- `bun run typecheck` and `bun run validate` pass.
