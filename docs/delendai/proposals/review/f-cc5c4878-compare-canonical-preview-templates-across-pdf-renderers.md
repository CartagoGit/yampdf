---
id: f-cc5c4878
title: "Compare canonical Preview templates across PDF renderers"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:05:27.241Z
---

# f-cc5c4878 — Compare canonical Preview templates across PDF renderers

## goal

Run the same real Preview templates through paired offline render participants and expose qualified comparisons in Benchmarks.

## why

Synthetic fixtures alone do not measure production-shaped HTML, typography, images or authored document data.

## non-goals

- Changing published SDKs or installing new runtimes
- Replacing historical synthetic workloads

## slices

- global_gate: none

### S1 — Register canonical templates and verify identical inputs and output equivalence
- **Status**: review
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/corpus.service.ts`, `new:libs/benchmark-contract/preview-corpus.service.ts`, `libs/benchmark-contract/tests/workloads.spec.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `tools/scripts/benchmark/README.md`, `.github/workflows/benchmarks.yml`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/run.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test libs/benchmark-contract/tests/workloads.spec.ts` and review actual PDF geometry, extracted content, and raster results for the same catalog inputs."
- shipped-in: `968fc2431519`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Run `bun test libs/benchmark-contract/tests/workloads.spec.ts` and review actual PDF geometry, extracted content, and raster results for the same catalog inputs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":878000,"agent":"gpt-6.2-astra","at":"2026-12-30T22:05:36.594Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/f-cc5c4878-all/catalog-benchmarks","wallMs":878000}
