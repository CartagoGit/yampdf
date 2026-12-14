---
id: x-1c6621b4
title: "x-e38df7dd S3 follow-up: Carry the same projection deadline through HTTP publication"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-13
follows: x-e38df7dd S3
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
- **Status**: review
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/server/request-json.service.ts`, `apps/preview/tests/projection.spec.ts`, `docs/planning/05-runtime-security.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` and `bun run validate` pass. — proven by apps/preview/tests/projection.spec.ts"
- shipped-in: `9302d0541d03`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun run typecheck` and `bun run validate` pass.
