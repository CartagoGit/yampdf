---
id: v-a56c7f28
title: "Run independent core and SDK certification jobs concurrently"
kind: perf
status: done
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:03:48.884Z
shipped-in:
  - "6b609c268eb7ec77eaef7b60abd08d5e839fa7a8"
---

# v-a56c7f28 — Run independent core and SDK certification jobs concurrently

## goal

Remove the artificial dependency on the full Rust core suite before starting Tier-1 SDK certification while preserving the exact-tree aggregate and unchanged test coverage.

## why

In GitHub run 52386980274 the bindings runner waited until the 470-second Rust suite had completed, then spent 409 seconds independently provisioning the runner, compiling the core and testing the SDKs. Core and bindings share no job outputs, paths or services. The same runner timings imply roughly four minutes less wall time with Preview on the critical path.

## non-goals

- Changing which suites are selected, skipping a required job, weakening the exact-SHA certification gate, changing publication permissions, enabling bulk cancellation, or claiming an observed timing improvement before a comparable hosted run.

## slices

- global_gate: none

### S1 — Parallelize independent work while preserving aggregate validation
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/ci/certification.spec.ts`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: Retain the existing cumulative bindings selection and cancelled-workflow guard; the core and SDK jobs wait only on changes. Keep both required by the aggregate, and require separate successful current or retained exact-tree coverage. Reuse the current executable workflow audit and certification regression fixtures.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` and `bun tools/scripts/ci/workflows.script.ts`. Check the DAG permits both jobs to run concurrently and that a missing, failed, skipped or cancelled required job never advances that surface."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`. Preserve the exact PR and public-distribution release gates."
- shipped-in: `889cc9a38b0a`
- ledger: {"activeMs":279719,"agent":"gpt-6.2-sol","at":"2026-12-28T22:11:28.719Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-a56c7f28-S1/run-independent-core-and-sdk-certification-jobs","wallMs":279719}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @8a596c3
- review-log: approved by gpt-6-luna — verified at 6b609c268eb7, validate exit 0 and tests 98/98 claimed, no recorded run cited; acceptance 2/2: (1) In the claimed review unit, `bun test tools/scripts/ci/certification.spec.ts` passed 98/98 with 428 expectations and the exact `bun tools/scripts/ci/workflows.… (2) In the claimed review unit `bun run typecheck` exited 0, `bun run validate` passed, and `git diff --check` exited 0. The workflow audit confirms exact `ci` agg…

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` and `bun tools/scripts/ci/workflows.script.ts`. Check the DAG permits both jobs to run concurrently and that a missing, failed, skipped or cancelled required job never advances that surface.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`. Preserve the exact PR and public-distribution release gates.
