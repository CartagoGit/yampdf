---
id: x-dc631b64
title: "Use monotonic deadlines in Preview design assertions"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:01:25.462Z
---

# x-dc631b64 — Use monotonic deadlines in Preview design assertions

## goal

Make the real-browser design acceptance measure elapsed time reliably and distinguish a late projection diagnostic from a missing one.

## why

On exact develop 45644f95c the standalone 1280px design scenario passed 160 assertions, but the full run failed invalid-projection-blocked after the entire test reported 3432 ms, shorter than that check's 5000 ms deadline. The failure snapshot showed the expected JSON error already visible. The test computes deadlines with Date.now() in both Chrome and Bun, a clock subject to jumps. Use elapsed monotonic time and report exact predicate duration before classifying a timeout.

## non-goals

- Changing the projection debounce, acceptance wait windows, or the product's failure states.

## slices

- global_gate: none

### S1 — Use elapsed monotonic time and bound failure diagnostics
- **Status**: review
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` proves the complete design suite, including 1280px projection diagnostics."
  - "`bun run typecheck` exits 0."
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @57d87f0
- ledger: {"activeMs":746250,"agent":"gpt-6-luna","at":"2026-12-14T03:16:47.250Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-dc631b64-S1/monotonic-design-assertions","wallMs":746250}
- shipped-in: `8c9f5af60d37`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @57d87f0

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` proves the complete design suite, including 1280px projection diagnostics.
- `bun run typecheck` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:01:31.480Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-dc631b64-all-G2/work"}
