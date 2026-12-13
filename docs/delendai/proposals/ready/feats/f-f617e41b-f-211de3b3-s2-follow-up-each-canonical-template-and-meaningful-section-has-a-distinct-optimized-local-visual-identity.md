---
id: f-f617e41b
title: "f-211de3b3 S2 follow-up: Each canonical template and meaningful section has a distinct optimized local visual identity"
kind: feat
status: ready
type: proposal
track: preview
date: 2026-12-13
follows: f-211de3b3 S2
---

# f-f617e41b — f-211de3b3 S2 follow-up: Each canonical template and meaningful section has a distinct optimized local visual identity

## goal

Meet the criteria mai-code-2-flash found unmet in f-211de3b3 S2:

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at desktop and mobile and proves no thumbnail is broken, repeated, stretched or responsible for horizontal overflow.: design spec bailed at native HTML/CSS Preview startup because CDP WebSocket did not open within 3000 ms

## why

The review of f-211de3b3 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-211de3b3: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Each canonical template and meaningful section has a distinct optimized local visual identity
- **Status**: pending
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Exercise native lazy loading by revealing each gallery thumbnail and restoring the previous scroll positions. Preserve all existing geometry, distinct asset, and viewport assertions.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at desktop and mobile and proves no thumbnail is broken, repeated, stretched or responsible for horizontal overflow. — proven by apps/preview/tests/sdk-media.spec.ts, apps/preview/tests/design.spec.ts"

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at desktop and mobile and proves no thumbnail is broken, repeated, stretched or responsible for horizontal overflow.
