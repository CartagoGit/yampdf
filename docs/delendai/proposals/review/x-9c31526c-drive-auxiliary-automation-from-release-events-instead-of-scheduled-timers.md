---
id: x-9c31526c
title: "Drive auxiliary automation from release events instead of scheduled timers"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:06:51.250Z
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
- **Status**: review
- **Files**: `.github/workflows/benchmarks.yml`, `.github/workflows/nightly.yml`, `.github/workflows/package-downloads.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/benchmark-artifacts/README.md`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: Run the extended matrix only on numeric project publication. Refresh download data on verified published version changes. Keep benchmark input and completion triggers. Preserve manual recovery without schedules.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and check that all hosted workflows are free of schedules."
- shipped-in: `39bd255e754b`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and check that all hosted workflows are free of schedules.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":281304,"agent":"gpt-6.3-astra","at":"2026-12-29T21:07:00.767Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9c31526c-all/release-events","wallMs":281304}
