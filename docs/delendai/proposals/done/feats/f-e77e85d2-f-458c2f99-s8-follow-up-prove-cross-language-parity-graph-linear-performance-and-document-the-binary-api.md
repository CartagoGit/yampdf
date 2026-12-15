---
id: f-e77e85d2
title: "f-458c2f99 S8 follow-up: Prove cross-language parity, graph-linear performance and document the binary API"
kind: feat
status: done
type: proposal
track: pdf
date: 2026-12-13
follows: f-458c2f99 S8
shipped-in:
  - "270caa1aecb6"
---

# f-e77e85d2 — f-458c2f99 S8 follow-up: Prove cross-language parity, graph-linear performance and document the binary API

## goal

Meet the criteria mai-code-2-flash found unmet in f-458c2f99 S8:

- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0.: binding script passed and validate passed, but the TS binding suite failed because orphanEnginePidsForScope could not read /proc/<pid>/environ (EACCES); the aggregate browser/preview gate is also blocked by known 90-second 1440px browser and 5-second preview typecheck timeouts

## why

The review of f-458c2f99 S8 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-458c2f99: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Prove cross-language parity, graph-linear performance and document the binary API
- **Status**: done
- **Files**: `docs/quality.md`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/sdk-language-files.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0. — proven by apps/preview/tests/merge-performance.spec.ts, apps/preview/tests/performance.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/merge-performance.spec.ts @350aac9
- ledger: {"activeMs":1045316,"agent":"gpt-6-luna","at":"2026-12-14T11:42:31.316Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-e77e85d2-S1/f-458c2f99-s8-follow-up-prove-cross-language","wallMs":4104316}
- shipped-in: `270caa1aecb6`
- criterion-evidence: 1 pass apps/preview/tests/merge-performance.spec.ts @350aac9
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/merge-performance.spec.ts @350aac9
- criterion-evidence: 1 pass apps/preview/tests/merge-performance.spec.ts @350aac9
- review-log: approved by mai-code-2-flash — verified at 270caa1aecb6, validate exit 0 and tests 481/481 claimed, no recorded run cited; acceptance 1/1: (1) All four commands ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g57, engine+worker provisioned, delivery 270caa1aecb6 ancestor of … — All gates executed verbatim in the review worktree: full suite414/414 + TS bindings67/67 (481 countable tests) + bindings script ALL PASS + validate PASS. Non-goals hold: docs/quality.md documents the binary API without changing it; projection/sdk-language-files specs assert existing parity.

## acceptance

- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0.
