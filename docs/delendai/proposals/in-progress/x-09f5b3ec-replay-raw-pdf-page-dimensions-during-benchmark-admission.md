---
id: x-09f5b3ec
title: "Replay raw PDF page dimensions during benchmark admission"
kind: fix
status: in-progress
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T04:42:00.413Z
---

# x-09f5b3ec — Replay raw PDF page dimensions during benchmark admission

## goal

Recompute reported page boxes from raw qpdf output with the same geometry contract used by the runner.

## why

The 100 by 60 mm label misses the 0.5 point tolerance. Offline admission checks the reported boxes and raw page count but ignores contradictory raw dimensions.

## non-goals

- No widening the tolerance or changing CSS page settings, published receipts or workload dimensions.

## slices

- global_gate: none

### S1 — Share page geometry validation across live and retained comparisons
- **Status**: pending
- **Files**: `new:libs/benchmark-contract/render-geometry.service.ts`, `libs/benchmark-contract/artifacts/render-verification.service.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts`
- **Gate**: type
- **Decisions**: Replay raw qpdf MediaBox coordinates for every page and compare them to the receipt before applying the existing fixture tolerance.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts` with mismatched and malformed raw boxes and replay hosted evidence."

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts` with mismatched and malformed raw boxes and replay hosted evidence.
