---
id: x-a06fa8cf
title: "fix benchmark Python candidate release and branch selection"
kind: fix
status: done
type: proposal
track: all
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T18:46:59.510Z
shipped-in:
  - "9b07c5861306"
---

# x-a06fa8cf — fix benchmark Python candidate release and branch selection

## goal

Make the benchmark refresh locate the exact certified Python candidate on the repository default branch and select only its exact annotated project release with worker assets.

## why

The benchmark workflow queried registry candidates on main although normal candidates run on the repository default branch, and scanned arbitrary published tags before checking release assets, causing a certified Python candidate to be marked unavailable.

## non-goals

- No weakening of provenance, checksum, candidate receipt, worker asset, or release gates
- No publication or registry changes
- No change to benchmark measurement logic

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `.github/workflows/benchmarks.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` and the workflow audit test pass; the Python candidate lookup uses github.event.repository.default_branch, resolves the unique annotated exact project tag before gh release view, excludes component aliases, and preserves all checksum/provenance/worker gates."
- ledger: {"activeMs":343808,"agent":"gpt-5.6-luna","at":"2026-12-14T18:52:47.808Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-a06fa8cf-all/benchmark-python-candidate","wallMs":343808}
- shipped-in: `9b07c5861306`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 9b07c5861306, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) ran `bun tools/scripts/ci/workflows.script.ts` once: exit 0, CI WORKFLOWS AUDIT PASS; ran `bun run validate` once: exit 0, validate: PASS. The workflow maps BE… — Gate is none. Both executable checks exited 0. Candidate commit 9b07c5861306 changes only .github/workflows/benchmarks.yml and the observed code matches all acceptance details.

## acceptance

- `bun run validate` and the workflow audit test pass; the Python candidate lookup uses github.event.repository.default_branch, resolves the unique annotated exact project tag before gh release view, excludes component aliases, and preserves all checksum/provenance/worker gates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T18:47:03.909Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-a06fa8cf-all/benchmark-python-candidate"}
