---
id: v-8778ba89
title: "Reuse native certification for benchmark-only changes"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T17:20:51.585Z
---

# v-8778ba89 — Reuse native certification for benchmark-only changes

## goal

Keep exact cumulative certification and the benchmark check while reusing valid native evidence for a demonstrably benchmark-only source change.

## why

The benchmark refresh repair demonstrates that broad tools/** and .github/workflows/** path classifiers rerun every native product surface for tooling that does not change the renderer or binding. These runs occupy the same release certification queue.

## non-goals

- Skipping the exact release gate or allowing failed checks through promotion.
- Treating shared package, renderer, contract or certification tooling as benchmark-only.

## slices

- global_gate: none

### S1 — Classify the proven benchmark-only scope
- **Status**: review
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the current cumulative evidence evaluator. Add an explicitly tested benchmark-only classification for the application tooling, benchmark fixtures and its isolated workflow, checking actual consumers and preserving Docs, benchmark refresh and the always-run gate. Unknown or shared inputs retain conservative native impact. Keep exact commit and ancestry links for every retained surface.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts` proves that benchmark-only changes preserve equivalent native certification but shared package, Cargo, Preview, SDK contracts and proof workflow changes still invalidate their relevant surfaces."
  - "`bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass. Compare hosted execution minutes and the same exact receipt coverage from a benchmark-only change before and after the adjustment."
- shipped-in: `f4aae6b0a4df`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts` proves that benchmark-only changes preserve equivalent native certification but shared package, Cargo, Preview, SDK contracts and proof workflow changes still invalidate their relevant surfaces.
- `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass. Compare hosted execution minutes and the same exact receipt coverage from a benchmark-only change before and after the adjustment.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":342000,"agent":"gpt-6-luna","at":"2026-12-14T17:20:55.880Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/v-8778ba89-all-G2/benchmark-certification-scope","wallMs":2496000}
