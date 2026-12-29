---
id: x-998b52df
title: "Refresh benchmarks only after successful producer workflows"
kind: fix
status: ready
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:05:13.379Z
---

# x-998b52df — Refresh benchmarks only after successful producer workflows

## goal

Avoid starting the expensive cumulative benchmark toolbox on failed, cancelled or noncanonical producer workflow runs.

## why

The benchmark workflow listens for any completed npm, worker or registry candidate workflow. The failed historical PyPI and npm proof paths produce no new admitted comparison artifacts. Starting a cold toolbox after those failures provides no new verified comparison.

## non-goals

- Reducing the benchmark corpus, suppressing scheduled or manually requested refreshes, or changing the certification and package release jobs.

## slices

- global_gate: none

### S1 — Guard the benchmark refresh before runner allocation
- **Status**: pending
- **Files**: `.github/workflows/benchmarks.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` to enforce the canonical successful upstream run condition and preserve existing refresh triggers."
  - "Run `bun test tools/scripts/ci/certification.spec.ts` and `bun run validate`."

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` to enforce the canonical successful upstream run condition and preserve existing refresh triggers.
- Run `bun test tools/scripts/ci/certification.spec.ts` and `bun run validate`.
