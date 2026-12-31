---
id: f-a8b38463
title: "Compare multiple verified packages in language-specific benchmarks"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:47:09.612Z
shipped-in:
  - "608a8ee98e86d134a7a0864c51f57f733093a1b4"
---

# f-a8b38463 — Compare multiple verified packages in language-specific benchmarks

## goal

Compare one selected SDK language across multiple verified PDF packages with responsive, accessible timing charts in the Pages Benchmarks app.

## why

The Pages Benchmarks view currently compares one alternative package at a time and its timing bars lack a responsive accessible multi-package summary. A language-first multi-package view should make actual verified alternatives easy to compare and highlight workloads where YamPdf is slower for optimization review.

## non-goals

- Changing benchmark producers, workload definitions, or package publication workflows.
- Adding simulated, unverified, or cross-language measurements.
- Claiming causes for slower measurements or changing benchmark semantics.
- Deploying the Pages site.

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/src/data/studio.model.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/tests/studio.spec.ts`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/benchmarks/src/components/studio-view.component.spec.ts apps/benchmarks/tests/studio.spec.ts apps/docs/tests/benchmarks.spec.ts` verifies package cohorts, actual timing and size medians, optimization-candidate labels, localized controls, responsive viewports, keyboard access and existing single-package links."
  - "`bun run typecheck` passes."
  - "`git diff --check` passes."
- shipped-in: `608a8ee98e86`
- ledger: {"activeMs":448108,"agent":"gpt-6-luna","at":"2026-12-29T23:12:50.108Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-a8b38463-S1/compare-multiple-verified-packages-in-language","wallMs":448108}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass apps/benchmarks/src/components/studio-view.component.spec.ts,apps/benchmarks/tests/studio.spec.ts,apps/docs/tests/benchmarks.spec.ts @7ef8851
- review-log: approved by gpt-6.3-astra — verified at 608a8ee98e86, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 3/3: (1) 30 tests, 335 assertions passed against paired-final evidence. Inspected comparatorCohort for current status, comparison set, language and workload. Verified m… (2) TypeScript noEmit succeeded. (3) git diff --check and git show --check passed. — Reviewed shipped changes and verified current comparisons at a7dd9b73b. See release-0.77.0/g12-bench.log, g12-types.log and g12-gate.log. This does not certify additional competitor packages.

## acceptance

- `bun test apps/benchmarks/src/components/studio-view.component.spec.ts apps/benchmarks/tests/studio.spec.ts apps/docs/tests/benchmarks.spec.ts` verifies package cohorts, actual timing and size medians, optimization-candidate labels, localized controls, responsive viewports, keyboard access and existing single-package links.
- `bun run typecheck` passes.
- `git diff --check` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-29T22:47:20.402Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-a8b38463-all-G2/work"}
