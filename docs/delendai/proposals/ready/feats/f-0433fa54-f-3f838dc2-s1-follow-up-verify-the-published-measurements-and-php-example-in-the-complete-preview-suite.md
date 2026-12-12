---
id: f-0433fa54
title: "f-3f838dc2 S1 follow-up: Verify the published measurements and PHP example in the complete Preview suite"
kind: feat
status: ready
type: proposal
track: preview
date: 2026-12-12
follows: f-3f838dc2 S1
---

# f-0433fa54 — f-3f838dc2 S1 follow-up: Verify the published measurements and PHP example in the complete Preview suite

## goal

Meet the criteria gpt-5.6-luna found unmet in f-3f838dc2 S1:

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts: `bun run test:preview` aborts before running any test at today's develop head: 'Cannot find module react/jsx-dev-runtime from apps/preview/src/client/components/viewer-progress.component.tsx' — a component landed AFTER this slice's delivery (d36653ee bounded viewer primitives) imports JSX at test runtime while apps/preview lacks a tsconfig.json extending the root's jsxImportSource=preact; bun run --cwd apps/preview test does not inherit the root config. Reproduces identically in the shared checkout; from the repo root the same spec passes

## why

The review of f-3f838dc2 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-3f838dc2: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify the published measurements and PHP example in the complete Preview suite
- **Status**: pending
- **Files**: `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts — proven by apps/preview/tests/preview.spec.ts"

## acceptance

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts
