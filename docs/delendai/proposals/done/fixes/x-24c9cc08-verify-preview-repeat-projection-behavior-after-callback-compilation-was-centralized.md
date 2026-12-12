---
id: x-24c9cc08
title: "Verify Preview repeat projection behavior after callback compilation was centralized"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T05:47:20.047Z
shipped-in:
  - "a8b9c050cac9"
---

# x-24c9cc08 — Verify Preview repeat projection behavior after callback compilation was centralized

## goal

Restore the Preview repeat gate after browser TypeScript by verifying the shared callback at the feature boundary.

## why

Hosted CI 48937022458 failed only the repeat wiring assertion that matches the removed inline Function constructor expression. The projection adapter now shares its callback compiler between browser TypeScript and JavaScript. Keep verifying callback argument order, row dimensions, and the neutral repeat job.

## non-goals

- Keep the public repeat and projection contracts and product implementation unchanged.

## slices

- global_gate: none

### S1 — Exercise repeat projection output through the real adapter
- **Status**: done
- **Files**: `apps/preview/tests/repeat.spec.ts`
- **Gate**: type
- **Decisions**: Replace the assertions about the private callback expression with a direct adapter test. Keep count-mode wiring coverage and test that browser data mode emits renderBatch with ordered data, the shared callback arguments and per-row dimensions.
- acceptance:
  - "`bun test apps/preview/tests/repeat.spec.ts --timeout 60000` passes, including count repeat and browser expansion without matching private compile syntax."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `a8b9c050cac9`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at a8b9c050cac9, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 2/2: (1) Full repeat spec passed 16/16 tests with 224 assertions. Count wiring, browser callback expansion, live real-core repeat count=3, and 3-page output passed. (2) bun run typecheck passed with no TypeScript errors; bun run validate reported PASS. — Verified the exact repeat spec and live adapter path in G4 after provisioning the pinned engine. All 16 repeat tests passed, including browser callback expansion and the real count=3 3-page render.

## acceptance

- `bun test apps/preview/tests/repeat.spec.ts --timeout 60000` passes, including count repeat and browser expansion without matching private compile syntax.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T05:47:25.443Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-24c9cc08-all-G4/work"}
