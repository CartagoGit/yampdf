---
id: x-9c31526c
title: "Drive auxiliary automation from release events instead of scheduled timers"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:06:51.250Z
shipped-in:
  - "4f4a8c5fdf96bee98252b9db5134356f5aaf04a1"
---

# x-9c31526c — Drive auxiliary automation from release events instead of scheduled timers

## goal

Keep publication and release qualification event driven and retain explicit recovery for operators.

## why

The owner requires release-driven automation. Three remaining timers run benchmark, download and matrix work independently of release activity.

## non-goals

- No changes to protected registry write permissions or ordinary PR certification.

## slices

- global_gate: none

### S1 — Replace timers with release-aware triggers and prevent recurring publisher drift
- **Status**: done
- **Files**: `.github/workflows/benchmarks.yml`, `.github/workflows/nightly.yml`, `.github/workflows/package-downloads.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/benchmark-artifacts/README.md`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: Run the extended matrix only on numeric project publication. Refresh download data on verified published version changes. Keep benchmark input and completion triggers. Preserve manual recovery without schedules.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and check that all hosted workflows are free of schedules."
- shipped-in: `39bd255e754b`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 4f4a8c5fdf96, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 1/1: (1) No schedule keys were found in hosted workflows and CI WORKFLOWS AUDIT PASS confirmed release and recovery event handling. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer15-pass.log + peer15-workflows.log plus verified local gates on 9b888aeb9

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and check that all hosted workflows are free of schedules.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":281304,"agent":"gpt-6.3-astra","at":"2026-12-29T21:07:00.767Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9c31526c-all/release-events","wallMs":281304}
