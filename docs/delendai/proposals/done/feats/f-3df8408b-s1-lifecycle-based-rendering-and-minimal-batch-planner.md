---
id: f-3df8408b
title: "S1: lifecycle-based rendering and minimal batch planner"
kind: feat
status: done
type: proposal
track: s1
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T02:23:34.888Z
last-transition-id: e837f588-f213-408c-9ffe-989fa8dab4a8
last-correlation-id: e837f588-f213-408c-9ffe-989fa8dab4a8
last-transition-from: review
last-transition-at: 2026-12-03T03:03:32.419Z
shipped-in:
  - "f4e42a868754"
---

# f-3df8408b — S1: lifecycle-based rendering and minimal batch planner

## goal

Replace the spike's fixed settle sleeps with real CDP lifecycle/font readiness waits, prove the batch hypothesis (100 labels <= 5s) or record honestly why not, and keep the dimensional oracle green; establish the reusable render-session module the S1 core will grow from.

## why

S0 measured 172.9-202.3 ms per label dominated by a fixed 120 ms settle per render (docs/planning/S0-RESULTS.md). The roadmap S1 gate requires reproducible render with proper waits; waiting on Page lifecycle events plus document.fonts.ready removes the artificial floor and is the prerequisite for any honest performance claim.

## non-goals

- No Rust core yet (transport decision stays ADR-005 P)
- No packaging or registry publishing
- No new CSS capabilities beyond what the engine already does
- No insecure updater

## slices

- global_gate: none

### S1 — Lifecycle waits + reusable render session
- **Status**: done
- **Files**: `new:tools/scripts/spike/render-session.script.ts`, `tools/scripts/spike/render.script.ts`, `tools/scripts/spike/bench.script.ts`, `tools/scripts/spike/worker.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/spike/bench.script.ts --counts 1,100 --direct 0` exits 0 with lifecycle waits and cleanupPass true"
- shipped-in: `e02df51286cf`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f4e42a868754, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer executed it in its own worktree at develop head: exit 0, 100 labels at 50.0 ms/label, cleanupPass true, zero orphans — Independent APPROVE: real lifecycle waits, 3.4x faster than S0

### S2 — Re-measure and record S1 evidence
- **Status**: done
- **Files**: `docs/planning/S0-RESULTS.md`, `new:docs/planning/S1-RESULTS.md`, `docs/adr/ADR-S0-001-engine-and-transport.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with S1-RESULTS recorded"
- shipped-in: `1ab68fef911c`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f4e42a868754, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran delendai validate (passed true) and bun run validate PASS; S1-RESULTS.md contains measured tables: networkIdle 573ms rejected, load-only 52.9-55.1… — Independent APPROVE: evidence honest, gaps declared

## acceptance

- `bun tools/scripts/spike/bench.script.ts --counts 1,100 --direct 0` exits 0 with lifecycle waits and cleanupPass true
- `bun run validate` exits 0 with S1-RESULTS recorded
