---
id: v-8778ba89
title: "Reuse native certification for benchmark-only changes"
kind: perf
status: done
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T17:20:51.585Z
shipped-in:
  - "f4aae6b0a4df"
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
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the current cumulative evidence evaluator. Add an explicitly tested benchmark-only classification for the application tooling, benchmark fixtures and its isolated workflow, checking actual consumers and preserving Docs, benchmark refresh and the always-run gate. Unknown or shared inputs retain conservative native impact. Keep exact commit and ancestry links for every retained surface.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts` proves that benchmark-only changes preserve equivalent native certification but shared package, Cargo, Preview, SDK contracts and proof workflow changes still invalidate their relevant surfaces."
  - "`bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass. Compare hosted execution minutes and the same exact receipt coverage from a benchmark-only change before and after the adjustment."
- shipped-in: `f4aae6b0a4df`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f4aae6b0a4df, validate exit 0 and tests 79/79 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the g66-2 review worktree at the delivery tree (f4aae6b0a4df, ancestor of HEAD and origin/develop): exit 0, 79 pass, 0 fail (315 exp… (2) Both ran exactly as declared, exit 0: workflows audit 'CI WORKFLOWS AUDIT PASS' and 'validate: PASS'. Comparison: before, a benchmark-only change (workflows/be… — Delivery f4aae6b0a4df verified in the review worktree: excludedPathPatterns added to ICertificationSurface with validation (malformed exclusions rejected, duplicate-entry guard), BENCHMARK_ONLY_PATHS exempted from core/bindings-tier1/preview surfaces, docs surface gains the benchmark paths (Docs preserved), benchmark refresh and always-run gate untouched. All three acceptance commands green on first attempt. A failure in files the slice did not touch would not be the slice's; none occurred — gates all passed.

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts` proves that benchmark-only changes preserve equivalent native certification but shared package, Cargo, Preview, SDK contracts and proof workflow changes still invalidate their relevant surfaces.
- `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass. Compare hosted execution minutes and the same exact receipt coverage from a benchmark-only change before and after the adjustment.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":342000,"agent":"gpt-6-luna","at":"2026-12-14T17:20:55.880Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/v-8778ba89-all-G2/benchmark-certification-scope","wallMs":2496000}
