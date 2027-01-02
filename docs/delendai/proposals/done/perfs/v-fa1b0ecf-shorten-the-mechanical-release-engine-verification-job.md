---
id: v-fa1b0ecf
title: "Shorten the mechanical Release Engine verification job"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T03:54:55.908Z
shipped-in:
  - "968275dbad01905ad8409bb0894ef52b17a9d4bf"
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
- **Status**: done
- **Files**: `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: Use the existing pinned Bun and the same exact test directory, timeout and gate. Try two isolated file workers in a draft CI run. Retain the current serial mode if the hosted run cannot reproduce equal coverage and better timing.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/ --timeout 60000` and `bun test tools/scripts/release/engine/tests/ --timeout 60000 --parallel=2`. Compare case identity, spec count, pass and skip counts, and assertions with the serial run."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`. Use `gh run view` to verify that the exact hosted draft Release Engine gate is faster than the equivalent serial job without adding a hosted runner or changing gate conditions."
- shipped-in: `968275dbad01`
- ledger: {"activeMs":285184,"agent":"gpt-6.2-sol","at":"2026-12-29T04:01:55.184Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-fa1b0ecf-S1/shorten-the-mechanical-release-engine","wallMs":285184}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 968275dbad01, validate exit 0 and tests 351/351 claimed, no recorded run cited; acceptance 2/2: (1) Both local commands passed 351 tests, 0 skipped, 2287 assertions. Parsed hosted logs confirm the same 351 test case names across the same 31 spec files. (2) Workflow audit and validate passed, exit 0. `gh run view` confirms successful `gate` jobs in runs 52430301421 and 52444974201, with Release Engine steps at 37s… — Independent exact review passed both Release Engine test modes with identical 351-case/31-spec multiset and 2287 assertions; workflow audit and validate passed. Actual hosted run details confirm the changed gate succeeded at 37.08s serial and 22.65s parallel. Trial run later had unrelated cancellation/failure; the changed gate itself passed.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/ --timeout 60000` and `bun test tools/scripts/release/engine/tests/ --timeout 60000 --parallel=2`. Compare case identity, spec count, pass and skip counts, and assertions with the serial run.
- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`. Use `gh run view` to verify that the exact hosted draft Release Engine gate is faster than the equivalent serial job without adding a hosted runner or changing gate conditions.
