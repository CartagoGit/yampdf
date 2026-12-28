---
id: f-3b9340a8
title: "Show certified large PDF merge capacity in Benchmarks and Docs"
kind: feat
status: done
type: proposal
track: benchmark
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T17:58:35.910Z
shipped-in:
  - "0d2128daa1e74a1482c302eb11e8a7e41b454de1"
---

# f-3b9340a8 — Show certified large PDF merge capacity in Benchmarks and Docs

## goal

Publish browsable, exact-worker native file-merge capacity evidence through the same Benchmarks Studio and static Docs, with measured setup, engine, verification and memory separated.

## why

The release v0.52.0 worker at 930c0c8aa6f037129e071fd9f27c6decbb91e5e1 carries core 0.17.4 and remains the worker version selected by v0.53.1. Independent hosted-source runs on Linux x64 glibc validated 150000 distinct files and 150000 logical placements of one file, with zero retained generated PDFs after verification. The existing Studio only projects two-participant comparisons and cannot display these native-only results. Public pages should derive coverage from verified source receipts and keep a missing or stale report visible without hardcoded metrics.

## non-goals

- Do not infer universal limits, cross-OS coverage, competitor rankings or cross-language performance from native-only results.
- Do not publish to registries or deploy production. Do not retain generated PDF corpora or claim locally produced reports are hosted.

## slices

- global_gate: none

### S1 — Produce and verify bounded native capacity release evidence
- **Status**: done
- **DependsOn**: [f-6b87c664, f-a7a1d75d]
- **Files**: `tools/scripts/benchmark/file-merge-stress.service.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `new:libs/benchmark-contract/artifacts/native-capacity.service.ts`, `new:libs/benchmark-contract/artifacts/native-capacity.spec.ts`, `new:.github/workflows/native-capacity.yml`, `new:tools/scripts/benchmark-artifacts/native-capacity.script.ts`
- **Gate**: type
- **Decisions**: Use the existing workload registry, release worker verification, receipt and toolbox. Match the exact annotated release and carried core worker identity, and require matching worker manifests or attested artifact identity, declared input counts, independent page semantics and verified teardown.
Run the resource-bounded workloads sequentially in a read-only manually selected CI lane. Preserve only bounded summaries and their checksums with exact workload identity, schema, run, toolbox, limits, corpus and output digests. Native receipts have a distinct type from two-participant comparison attempts.
- acceptance:
  - "Run `bun test libs/benchmark-contract/artifacts/native-capacity.spec.ts tools/scripts/benchmark/tests/runner.spec.ts` with malformed, missing, stale, wrong-worker, incorrect-source-count and valid native receipts for distinct, repeated and optional 200000-file workloads."
  - "Run `bun run typecheck` and `bun run validate`; demonstrate a small isolated fixture using the same workflow admission and a read-only artifact plan, and verify an exact certified 150000-input pair without registry writes."
- shipped-in: `1d439b058fd3`
- ledger: {"activeMs":632230,"agent":"gpt-6.2-sol","at":"2026-12-28T18:13:33.230Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3b9340a8-S1/show-certified-large-pdf-merge-capacity-in","wallMs":632230}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass libs/benchmark-contract/artifacts/native-capacity.spec.ts,tools/scripts/benchmark/tests/runner.spec.ts @0b439ad
- review-log: approved by gpt-6-luna — verified at 0d2128daa1e7, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 2/2: (1) At exact S1 landing 0d2128daa1e74a1482c302eb11e8a7e41b454de1, I reran the named suite: 27 passed, 0 failed, 158 assertions. It exercises missing/incomplete art… (2) At the review checkout containing the exact S1 landing, `bun run typecheck` and `bun run validate` both exited 0. The retained isolated packed artifact and exa… — Independent review of S1 delivering merge 0d2128daa1e74a1482c302eb11e8a7e41b454de1; shipped-in 1d439b058fd37d2635f1a395d532dc8ed4dd268c is included. Ran the exact S1 suite (27/27, 158 assertions), typecheck, and validate. Replayed the packed three-receipt artifact through the native-capacity verifier for exact v0.53.1 and v0.52.0 releases; 150k distinct, 150k repeated, and optional 200k distinct receipts all matched and retain local producer identity. No registry writes or hosted workflow claim.

### S2 — Project validated native capacity in the shared Benchmarks experience
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/tests/studio.spec.ts`, `.github/actions/build-docs/action.yml`, `new:apps/benchmarks/src/components/native-capacity-panel.component.tsx`, `apps/benchmarks/src/server/studio.script.ts`, `apps/docs/src/server/build.script.ts`
- **Gate**: type
- **Decisions**: Show native workload readings separately from paired comparison data, with exact release, worker, platform and verified receipt links. Use the existing shared theme, locale, accessibility and reduced-motion contract in the local CLI app and static Docs.
Render distinct input count and logical placements, separately measured timings and resource budget. Display a missing or superseded receipt state without pretending the currently selected package is certified.
- acceptance:
  - "Run `bun test apps/benchmarks/tests/studio.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts` for current, historical, missing and corrupt native results and unchanged paired-comparison behavior."
  - "Run `bun run docs:build`, `bun run typecheck` and `bun run validate`. Verify native metrics and receipt links agree in both supported locales and the layout remains accessible and responsive."
- shipped-in: `1de54f0fde45`
- ledger: {"activeMs":13724,"agent":"gpt-6.2-sol","at":"2026-12-28T18:22:41.724Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3b9340a8-S2/show-certified-large-pdf-merge-capacity-in","wallMs":13724}
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- follow-up: f-00dba557
- criterion-evidence: 1 pass apps/benchmarks/tests/studio.spec.ts,apps/benchmarks/src/components/studio-view.component.spec.ts @acfdd3e
- review-log: requested_changes by gpt-6-luna — The current UI and Docs proof render, but S2 acceptance criterion 1 is not fully covered. `readStudioNativeCapacity` has no direct test; the only native component spec injects one mock historical local receipt. Existing absent/malformed tests exercise paired benchmark snapshots, not native-capacity results. Please add deterministic reader/integration tests for current, historical, missing and corrupt native artifacts, while asserting paired comparisons remain unchanged; then rerun the named suite.; unmet: Run `bun test apps/benchmarks/tests/studio.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts` for current, historical, missing and corrupt native results and unchanged paired-comparison behavior. => At exact S2 landing 514dc3378fe9a0c0241fb133c875371bb3efce7b the named suite passes 13/13 with 57 assertions when the paired bundle is supplied, but no test invokes readStudioNativeCapacity. The component spec covers only one mocked historical local result. Missing/corrupt tests in studio.spec.ts cover paired benchmark snapshots rather than native-capacity receipts, and no native current-state test exists. Add deterministic native reader/integration coverage for all four required states and retain the paired-comparison assertions.

## acceptance

- Run `bun test libs/benchmark-contract/artifacts/native-capacity.spec.ts tools/scripts/benchmark/tests/runner.spec.ts` with malformed, missing, stale, wrong-worker, incorrect-source-count and valid native receipts for distinct, repeated and optional 200000-file workloads.
- Run `bun run typecheck` and `bun run validate`; demonstrate a small isolated fixture using the same workflow admission and a read-only artifact plan, and verify an exact certified 150000-input pair without registry writes.
- Run `bun test apps/benchmarks/tests/studio.spec.ts apps/benchmarks/src/components/studio-view.component.spec.ts` for current, historical, missing and corrupt native results and unchanged paired-comparison behavior.
- Run `bun run docs:build`, `bun run typecheck` and `bun run validate`. Verify native metrics and receipt links agree in both supported locales and the layout remains accessible and responsive.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T17:58:41.306Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3b9340a8-all/native-capacity-evidence"}
