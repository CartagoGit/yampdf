---
id: v-fa1b0ecf
title: "Shorten the mechanical Release Engine verification job"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T03:54:55.908Z
---

# v-fa1b0ecf — Shorten the mechanical Release Engine verification job

## goal

Complete the same mandatory Release Engine verification with lower promotion latency on one runner.

## why

The exact v0.57.0 promotion run 52430301421 spent 37 seconds in the mandatory Release Engine step. A local comparison on 687716b63 ran the same 351 cases and 2287 assertions across 31 spec files in 64.42 seconds serially and 33.48 seconds with two isolated workers. Evidence is retained in release-engine-gate-local-timing.json. The hosted runner uses a different pinned Bun version, so local results do not prove the CI improvement.

## non-goals

- Skipping release tests, weakening certification or publisher admission, adding hosted runners, or changing registry behavior.

## slices

- global_gate: none

### S1 — Prove bounded file-level execution on the promotion runner
- **Status**: review
- **Files**: `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: Use the existing pinned Bun and the same exact test directory, timeout and gate. Try two isolated file workers in a draft CI run. Retain the current serial mode if the hosted run cannot reproduce equal coverage and better timing.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/ --timeout 60000` and `bun test tools/scripts/release/engine/tests/ --timeout 60000 --parallel=2`. Compare case identity, spec count, pass and skip counts, and assertions with the serial run."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`. Use `gh run view` to verify that the exact hosted draft Release Engine gate is faster than the equivalent serial job without adding a hosted runner or changing gate conditions."
- shipped-in: `968275dbad01`
- ledger: {"activeMs":285184,"agent":"gpt-6.2-sol","at":"2026-12-29T04:01:55.184Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-fa1b0ecf-S1/shorten-the-mechanical-release-engine","wallMs":285184}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/release/engine/tests/ --timeout 60000` and `bun test tools/scripts/release/engine/tests/ --timeout 60000 --parallel=2`. Compare case identity, spec count, pass and skip counts, and assertions with the serial run.
- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`. Use `gh run view` to verify that the exact hosted draft Release Engine gate is faster than the equivalent serial job without adding a hosted runner or changing gate conditions.
