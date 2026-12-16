---
id: f-0433fa54
title: "f-3f838dc2 S1 follow-up: Verify the published measurements and PHP example in the complete Preview suite"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-12
follows: f-3f838dc2 S1
shipped-in:
  - "ac333964f421f9e4a935d204beb7c2e2d7c64ee1"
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
- **Status**: done
- **Files**: `new:apps/preview/tsconfig.json`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Extend the repository TypeScript configuration from the Preview workspace so Bun uses the same Preact JSX runtime from either working directory. Scope the app config to its own sources and tests.
- acceptance:
  - "`bun run --cwd apps/preview test --test-name-pattern "app validates empty HTML"` resolves Preact JSX and executes the previously unreachable test."
  - "`bun run test:preview --timeout 60000` passes the complete Preview suite from its regular app workspace, including published measurements after draft edits and the exact PHP example renderer."
  - "`bun run validate` passes."
- ledger: {"activeMs":151242,"agent":"gpt-6.2-sol","at":"2026-12-12T22:32:30.242Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-0433fa54-S1/f-3f838dc2-s1-follow-up-verify-the-published","wallMs":3460242}
- shipped-in: `899a89b8c1ab`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ac333964f421, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) preview-cwd-complete.log records the complete app-workspace suite with 392 pass, 1 intentional skip, 0 fail. (2) preview-cwd-complete.log records 392 pass, 1 intentional skip, 0 fail, 12028 expect() calls across 393 tests; exact PHP receipt is recorded in preview-output-f… (3) preview-cwd-complete-validate.log and preview-cwd-verified-delivery.log both record validate: PASS. — Independent approval at exact delivered SHA ac333964f421f9e4a935d204beb7c2e2d7c64ee1. Existing evidence records the complete regular-workspace Preview suite, exact PHP render receipt, validation PASS, and delivered source/guard confirmation. No additional long suite run duplicated; no integration/publish performed.

## acceptance

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts
- `bun run --cwd apps/preview test --test-name-pattern "app validates empty HTML"` resolves Preact JSX and executes the previously unreachable test.
- `bun run test:preview --timeout 60000` passes the complete Preview suite from its regular app workspace, including published measurements after draft edits and the exact PHP example renderer.
- `bun run validate` passes.
