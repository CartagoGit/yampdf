---
id: f-1ed9ad6f
title: "Make benchmark multi-comparison charts easier to read"
kind: feat
status: review
type: proposal
track: benchmarks
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:59:19.750Z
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
- **Status**: review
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
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- criterion-evidence: 2 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- criterion-evidence: 3 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217
- criterion-evidence: 4 pass apps/benchmarks/src/components/studio-view.component.spec.ts @cfab217

## acceptance

- apps/benchmarks/src/components/studio-view.component.spec.ts verifies chart medians, units, and matched pair counts use the paired evidence
- apps/benchmarks/src/components/studio-view.component.spec.ts verifies readable chart bars across substantially different values
- apps/benchmarks/src/components/studio-view.component.spec.ts verifies displayed timing and sample context comes only from evidence
- bun test apps/benchmarks/src/components/studio-view.component.spec.ts passes

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-30T16:59:26.394Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-1ed9ad6f-all-G2/work"}
