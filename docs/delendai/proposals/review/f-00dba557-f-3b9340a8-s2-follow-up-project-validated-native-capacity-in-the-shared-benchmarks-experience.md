---
id: f-00dba557
title: "f-3b9340a8 S2 follow-up: Project validated native capacity in the shared Benchmarks experience"
kind: feat
status: review
type: proposal
track: benchmark
date: 2026-12-28
follows: f-3b9340a8 S2
---

# f-00dba557 — f-3b9340a8 S2 follow-up: Project validated native capacity in the shared Benchmarks experience

## goal

Meet the criteria gpt-6-luna found unmet in f-3b9340a8 S2:

- Run `bun test apps/benchmarks/tests/studio.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts` for current, historical, missing and corrupt native results and unchanged paired-comparison behavior.: At exact S2 landing 514dc3378fe9a0c0241fb133c875371bb3efce7b the named suite passes 13/13 with 57 assertions when the paired bundle is supplied, but no test invokes readStudioNativeCapacity. The component spec covers only one mocked historical local result. Missing/corrupt tests in studio.spec.ts cover paired benchmark snapshots rather than native-capacity receipts, and no native current-state test exists. Add deterministic native reader/integration coverage for all four required states and retain the paired-comparison assertions.

## why

The review of f-3b9340a8 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-3b9340a8: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Project validated native capacity in the shared Benchmarks experience
- **Status**: review
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/tests/studio.spec.ts`, `.github/actions/build-docs/action.yml`, `new:apps/benchmarks/src/components/native-capacity-panel.component.tsx`, `apps/benchmarks/src/server/studio.script.ts`, `apps/docs/src/server/build.script.ts`
- **Gate**: type
- **Decisions**: Show native workload readings separately from paired comparison data, with exact release, worker, platform and verified receipt links. Use the existing shared theme, locale, accessibility and reduced-motion contract in the local CLI app and static Docs.
- acceptance:
  - "Run `bun test apps/benchmarks/tests/studio.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts` for current, historical, missing and corrupt native results and unchanged paired-comparison behavior. — proven by apps/benchmarks/src/components/studio-view.component.spec.ts, apps/benchmarks/tests/studio.spec.ts"
- shipped-in: `8a5a67de0f91`
- ledger: {"activeMs":73463,"agent":"gpt-6.2-sol","at":"2026-12-28T18:33:40.463Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-00dba557-S1/f-3b9340a8-s2-follow-up-project-validated-native","wallMs":73463}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/benchmarks/tests/studio.spec.ts,apps/benchmarks/src/components/studio-view.component.spec.ts @0046f25

## acceptance

- Run `bun test apps/benchmarks/tests/studio.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts` for current, historical, missing and corrupt native results and unchanged paired-comparison behavior. — proven by apps/benchmarks/src/components/studio-view.component.spec.ts, apps/benchmarks/tests/studio.spec.ts
