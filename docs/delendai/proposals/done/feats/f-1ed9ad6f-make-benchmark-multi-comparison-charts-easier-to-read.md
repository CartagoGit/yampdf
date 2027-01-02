---
id: f-1ed9ad6f
title: "Make benchmark multi-comparison charts easier to read"
kind: feat
status: done
type: proposal
track: benchmarks
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:59:19.750Z
shipped-in:
  - "42bc2f84cd3c86d59af66353ef035247014b4ce8"
---

# f-1ed9ad6f — Make benchmark multi-comparison charts easier to read

## goal

Improve the Benchmarks Studio multi-library comparison chart so real paired metrics, sample counts, units, and timing context are easier to compare across uneven ranges, while retaining evidence-backed values only.

## why

The Studio already supports multiple measured libraries, but a single shared linear scale can compress most rows when one comparator has a much larger value. Improve visual legibility and expose sampling/timing context from the existing verified evidence without introducing synthetic product measurements.

## non-goals

- Do not add or fabricate benchmark records
- Do not change benchmark workloads, runners, or evidence contracts
- Do not add libraries without verified evidence
- Do not modify global site styles or build configuration

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/studio-view.component.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "apps/benchmarks/src/components/studio-view.component.spec.ts verifies chart medians, units, and matched pair counts use the paired evidence"
  - "apps/benchmarks/src/components/studio-view.component.spec.ts verifies readable chart bars across substantially different values"
  - "apps/benchmarks/src/components/studio-view.component.spec.ts verifies displayed timing and sample context comes only from evidence"
  - "bun test apps/benchmarks/src/components/studio-view.component.spec.ts passes"
- shipped-in: `42bc2f84cd3c`
- ledger: {"activeMs":142251,"agent":"gpt-6-luna","at":"2026-12-30T17:09:03.251Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-1ed9ad6f-S1/make-benchmark-multi-comparison-charts-easier-to","wallMs":142251}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- criterion-evidence: 2 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- criterion-evidence: 3 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- criterion-evidence: 4 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- review-log: approved by gpt-6.3-astra — verified at 42bc2f84cd3c, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 4/4: (1) MultiComparatorChart uses pairedMedians per selected metric. Fixed fixture verifies median 120 ms and one matched pair; views also check units and missing opti… (2) The log1p scale tests retain a visible 120 ms bar beside 1,000,000 ms on one shared scale. Zero and unavailable are separate. (3) Checked matched-only counts and missing CPU coverage. The chart excludes incompatible rows and the overview separates dated history. (4) 30 tests and 335 assertions passed across Studio, evidence and Docs including this suite. — Reviewed shipped changes and verified current comparisons at a7dd9b73b. See release-0.77.0/g12-bench.log, g12-types.log and g12-gate.log. This does not certify additional competitor packages.

## acceptance

- apps/benchmarks/src/components/studio-view.component.spec.ts verifies chart medians, units, and matched pair counts use the paired evidence
- apps/benchmarks/src/components/studio-view.component.spec.ts verifies readable chart bars across substantially different values
- apps/benchmarks/src/components/studio-view.component.spec.ts verifies displayed timing and sample context comes only from evidence
- bun test apps/benchmarks/src/components/studio-view.component.spec.ts passes

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-30T16:59:26.394Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-1ed9ad6f-all-G2/work"}
