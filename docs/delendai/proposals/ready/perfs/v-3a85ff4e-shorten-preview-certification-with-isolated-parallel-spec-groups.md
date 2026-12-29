---
id: v-3a85ff4e
title: "Shorten Preview certification with isolated parallel spec groups"
kind: perf
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T02:59:17.631Z
---

# v-3a85ff4e — Shorten Preview certification with isolated parallel spec groups

## goal

Reduce the Preview CI critical path while running the same browser, real-PDF, and offline checks.

## why

In successful run 52435318169 the Preview test step took 436 seconds and remained on the critical path after the Core cache win. Six viewport browser cases spent 108.76 seconds running real-PDF checks, and two browser interaction cases took 45.20 seconds. Test execution is the bottleneck, not promotion verification.

## non-goals

- Removing use cases, reducing viewport or SDK coverage, sharing mutable server state between workers, or increasing runner count or paid usage.

## slices

- global_gate: none

### S1 — Compare bounded file-level isolation with the current Preview suite
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/ci/preview-spec-shards.script.ts`
- **Gate**: type
- **Decisions**: Keep the same preview-suite identity and one runner. Measure two isolated processes after one toolbox and browser setup; preserve within-file order, independent temporary output, port behavior and cleanup. Discover the spec set from the existing Preview test directory, cover every discovered spec exactly once, capture both exit codes, and retain serial mode until measurements meet the acceptance gate.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`; exercise successful workers plus a deliberate failing-worker fixture, verify exit propagation and scratch cleanup."
  - "Compare the same exact Preview tests on the same runner class with `gh run view 52435318169` as a baseline. Require equal discovered test files, equal pass/skip counts, and a faster test step without runner OOM or flaky retries before enabling parallel mode."

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`; exercise successful workers plus a deliberate failing-worker fixture, verify exit propagation and scratch cleanup.
- Compare the same exact Preview tests on the same runner class with `gh run view 52435318169` as a baseline. Require equal discovered test files, equal pass/skip counts, and a faster test step without runner OOM or flaky retries before enabling parallel mode.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T02:59:24.141Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-3a85ff4e-all/work"}
