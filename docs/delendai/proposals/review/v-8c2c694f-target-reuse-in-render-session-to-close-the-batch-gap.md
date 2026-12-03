---
id: v-8c2c694f
title: "Target reuse in render session to close the batch gap"
kind: perf
status: review
type: proposal
track: s1
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T03:24:03.751Z
last-transition-id: 25947ebe-b2b8-4570-8aff-da2ef0c92b2c
last-correlation-id: 25947ebe-b2b8-4570-8aff-da2ef0c92b2c
last-transition-from: in-progress
last-transition-at: 2026-12-03T03:30:52.857Z
shipped-in:
  - "df3558dc9f94"
---

# v-8c2c694f — Target reuse in render session to close the batch gap

## goal

Reuse one CDP target across sequential renders in a RenderSession (navigate again instead of create/attach/close per label) to cut the ~50ms/label overhead, re-measure 100/1000 batches, and record whether the roadmap hypothesis (100 labels <= 5s, 1000 <= 30s) is met.

## why

S1-RESULTS measured 52.9-55.1 ms/label with load-only waits; 100 labels = 5.29s (6% over the 5s hypothesis) and 1000 = 55.1s (vs 30s). The remaining cost is per-label Target.createTarget/attach/close plus navigation setup. Reusing the target within a job is the roadmap planner model and the cheapest next optimization; measure before claiming.

## non-goals

- No concurrent contexts yet (next step if reuse is insufficient)
- No Rust core
- No engine change

## slices

- global_gate: none

### S1 — Target reuse + re-measure
- **Status**: done
- **Files**: `tools/scripts/spike/render-session.script.ts`, `tools/scripts/spike/bench.script.ts`, `docs/planning/S1-RESULTS.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/spike/bench.script.ts --counts 1,100 --direct 0` exits 0 with cleanupPass true and re-measured numbers recorded in S1-RESULTS.md"
- shipped-in: `e694616af416`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at df3558dc9f94, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer re-executed independently: exit 0, 100 labels 1,895 ms (18.9 ms/label, under the 5s hypothesis), cleanupPass true; S1-RESULTS.md records 100=2.06s and… — Independent APPROVE: perf reproduced by reviewer

## acceptance

- `bun tools/scripts/spike/bench.script.ts --counts 1,100 --direct 0` exits 0 with cleanupPass true and re-measured numbers recorded in S1-RESULTS.md
