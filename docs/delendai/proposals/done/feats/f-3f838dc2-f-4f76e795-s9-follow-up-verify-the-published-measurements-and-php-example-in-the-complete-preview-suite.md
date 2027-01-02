---
id: f-3f838dc2
title: "f-4f76e795 S9 follow-up: Verify the published measurements and PHP example in the complete Preview suite"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-11
follows: f-4f76e795 S9
shipped-in:
  - "dc3450873e54"
---

# f-3f838dc2 — f-4f76e795 S9 follow-up: Verify the published measurements and PHP example in the complete Preview suite

## goal

Deliver f-4f76e795 S9, which was added while f-4f76e795 was in review:

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer.: S9 was added while f-4f76e795 was in review
- The existing browser evidence and raw SDK tests continue to pass without changes to production code.: S9 was added while f-4f76e795 was in review

## why

A proposal in review never returns to work: f-4f76e795 S9 is delegated here (follow-up), so the rest of f-4f76e795 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-4f76e795: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify the published measurements and PHP example in the complete Preview suite
- **Status**: done
- **Files**: `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts"
  - "The existing browser evidence and raw SDK tests continue to pass without changes to production code. — proven by apps/preview/tests/preview.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @c885355
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @c885355
- ledger: {"activeMs":42149,"agent":"gpt-6.2-sol","at":"2026-12-11T14:05:13.149Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3f838dc2-S1/assert-final-measurements-and-php-job","wallMs":42149}
- shipped-in: `dc3450873e54`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- follow-up: f-0433fa54
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @c885355
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @c885355
- review-log: requested_changes by gpt-5.6-luna — The delivered slice's own assertions are sound; today the FULL suite cannot run on develop at all because of a later environment regression unrelated to this slice: `bun run test:preview` (which cd's into apps/preview) fails before any test executes — viewer-progress.component.tsx (landed later by d36653ee's viewer primitives work) is transpiled with the default react/jsx-dev-runtime because apps/preview has no tsconfig.json applying the root's jsxImportSource=preact; reproduces in the shared checkout too (cd apps/preview && bun test tests/viewer-progress.spec.ts). From the repo root the transform is correct. Reconcile by adding apps/preview/tsconfig.json extending the root (or shipping the jsxImportSource through bunfig), then resubmit; the slice's own measurements and PHP-example assertions were exercised green in isolation earlier today (health test, sdk-media 14/14); unmet: The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts => `bun run test:preview` aborts before running any test at today's develop head: 'Cannot find module react/jsx-dev-runtime from apps/preview/src/client/components/viewer-progress.component.tsx' — a component landed AFTER this slice's delivery (d36653ee bounded viewer primitives) imports JSX at test runtime while apps/preview lacks a tsconfig.json extending the root's jsxImportSource=preact; bun run --cwd apps/preview test does not inherit the root config. Reproduces identically in the shared checkout; from the repo root the same spec passes
- review-attribution: gpt-6.2-sol from commit 8976c295eb5b names refs/heads/wip/implement/gpt-6.2-sol/f-3f838dc2-S1/assert-final-measurements-and-php-job (8976c295eb5b0ebfa682a6d3d64cfc14dcd65a79), opened by gpt-5.6-luna

## acceptance

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer.
- The existing browser evidence and raw SDK tests continue to pass without changes to production code.
