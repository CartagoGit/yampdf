---
id: x-1c6621b4
title: "x-e38df7dd S3 follow-up: Carry the same projection deadline through HTTP publication"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-13
follows: x-e38df7dd S3
shipped-in:
  - "9302d0541d03ab318f219c3e60fde4c7005d02af"
---

# x-1c6621b4 — x-e38df7dd S3 follow-up: Carry the same projection deadline through HTTP publication

## goal

Meet the criteria mai-code-2-flash found unmet in x-e38df7dd S3:

- `bun run typecheck` and `bun run validate` pass.: runtime/security tests and gates pass, but the slice snapshot is stale: its declared File tools/scripts/rust/native.helper.ts no longer exists on develop and was renamed to libs/native/native.helper.ts by e5989dc190a4

## why

The review of x-e38df7dd S3 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-e38df7dd: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Carry the same projection deadline through HTTP publication
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/server/request-json.service.ts`, `apps/preview/tests/projection.spec.ts`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` and `bun run validate` pass. — proven by apps/preview/tests/projection.spec.ts"
- shipped-in: `9302d0541d03`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 9302d0541d03, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 1/1: (1) `bun run typecheck` and `bun run validate` exited 0; the three scoped projection deadline tests passed 3/3 against controlled local fixtures, covering shared m… — Approved S1 only. Delivery merge 9302d0541d03ab318f219c3e60fde4c7005d02af contains the deadline implementation in its ancestry; exact current evidence f1b8c8af841d193d02bd7d68f6e4ce9f2166d96b records 3/3 scoped tests, typecheck, and validate. Independent rerun in this claimed worktree passed the same 3 tests, typecheck, and validate.

## acceptance

- `bun run typecheck` and `bun run validate` pass.
