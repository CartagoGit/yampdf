---
id: x-4bc865e4
title: "Preserve benchmark pair IDs in Python evidence"
kind: fix
status: in-progress
type: proposal
track: benchmark
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:24:25.925Z
---

# x-4bc865e4 — Preserve benchmark pair IDs in Python evidence

## goal

Retain seeded pair IDs in Python and WeasyPrint BenchmarkEvidence samples.

## why

The runner executes paired cold samples but the Python evidence projection omits pair from each BenchmarkSample.

## non-goals

- No dashboard expansion
- No public SDK coverage changes

## slices

- global_gate: none

### S1 — Include pair IDs in Python evidence
- **Status**: pending
- **Files**: `tools/scripts/benchmark/run.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/benchmark --bail` passes and generated Python/WeasyPrint observations retain each seeded pair ID."

## acceptance

- `bun test tools/scripts/benchmark --bail` passes and generated Python/WeasyPrint observations retain each seeded pair ID.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T14:24:30.479Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-4bc865e4-all/benchmark-pair-ids"}
