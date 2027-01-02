---
id: f-c7c9453f
title: "Measure registered in-memory merge sizes against PDFBox and FPDI"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T02:46:05.497Z
---

# f-c7c9453f — Measure registered in-memory merge sizes against PDFBox and FPDI

## goal

Publish distinct evidence for small, standard and full-contract Java and PHP PDF merges through the existing verified refresh.

## why

The public comparison currently shows only a ten-input trial for each language even though the same corpus and memory contract support two and sixty-four inputs.

## non-goals

- Do not raise the public merge limit, compare unlike workloads, add toolchains or simulate missing results.

## slices

- global_gate: none

### S1 — Drive Java and PHP benchmark admission, measurement, and verification from the ordered memory workload registry
- **Status**: review
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/artifacts/verify.service.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/java-pdfbox-lane.script.ts`, `tools/scripts/benchmark/java-participant-helper.script.java`, `tools/scripts/benchmark/php-participant-helper.script.php`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/README.md`, `tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts`, `tools/scripts/benchmark-artifacts/README.md`, `tools/scripts/benchmark/benchmark.service.ts`, `new:libs/benchmark-contract/merge-geometry.service.ts`
- **Gate**: type
- **Decisions**: Stage each public comparator once and isolate each trial. Require matching workload IDs, source cardinalities, source order, oracles and participant receipts. Retain prior verified results if a refresh fails.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests tools/scripts/benchmark/tests libs/benchmark-contract/tests` with workload admission and mismatch regressions."
  - "Run `bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=php` and repeat for Java with isolated output directories. Validate each measured result against the registered source count."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `62dbe4be79d8`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests tools/scripts/benchmark/tests libs/benchmark-contract/tests` with workload admission and mismatch regressions.
- Run `bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --language=php` and repeat for Java with isolated output directories. Validate each measured result against the registered source count.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":631680,"agent":"gpt-6.3-astra","at":"2026-12-31T02:46:11.246Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-c7c9453f-all/merge-comparisons","wallMs":631680}
