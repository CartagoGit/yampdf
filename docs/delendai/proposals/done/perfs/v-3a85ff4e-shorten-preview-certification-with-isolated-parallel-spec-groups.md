---
id: v-3a85ff4e
title: "Shorten Preview certification with isolated parallel spec groups"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T02:59:17.631Z
shipped-in:
  - "d077c302ad8373aa1d0f26afa04eaff970095c69"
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
- **Status**: done
- **Files**: `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: Use the pinned Bun test runner with two file workers on the same runner. Derive serial files and parallel exclusions from one list; the merge session, merge performance and projection specs observe shared scratch and run in the serial pass. Retain the same Preview job and toolbox setup. Compare exact file and case coverage and hosted time on a temporary develop-based PR before promoting the mode.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`; exercise successful workers plus a deliberate failing-worker fixture, verify exit propagation and scratch cleanup."
  - "Compare the same exact Preview tests on the same runner class with `gh run view 52435318169` as a baseline. Require equal discovered test files, equal pass/skip counts, and a faster test step without runner OOM or flaky retries before enabling parallel mode."
- shipped-in: `c0eb047775fc`
- ledger: {"activeMs":275594,"agent":"gpt-6.2-sol","at":"2026-12-29T03:23:54.594Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-3a85ff4e-S1/shorten-preview-certification-with-isolated","wallMs":1017594}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at d077c302ad83, validate exit 0 and tests 473/483 claimed, no recorded run cited; acceptance 2/2: (1) bun tools/scripts/ci/workflows.script.ts and bun run validate both passed; an ephemeral parallel Bun fixture had a successful worker exit 0, a deliberate worke… (2) Exact baseline run 52435318169 and trial 52438670786 both passed on the unchanged ubuntu-latest Preview job, attempt 1. The proof record confirms exact file/ca… — Independent approval on exact delivery merge d077c302ad8373aa1d0f26afa04eaff970095c69. The completed product-equivalent trial 52438670786 is the performance comparison; integrated CI 52440738418 is still running and is not used as a trial result.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`; exercise successful workers plus a deliberate failing-worker fixture, verify exit propagation and scratch cleanup.
- Compare the same exact Preview tests on the same runner class with `gh run view 52435318169` as a baseline. Require equal discovered test files, equal pass/skip counts, and a faster test step without runner OOM or flaky retries before enabling parallel mode.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T02:59:24.141Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-3a85ff4e-all/work"}
