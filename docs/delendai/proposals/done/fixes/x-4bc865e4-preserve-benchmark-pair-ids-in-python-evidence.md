---
id: x-4bc865e4
title: "Preserve benchmark pair IDs in Python evidence"
kind: fix
status: done
type: proposal
track: benchmark
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:24:25.925Z
shipped-in:
  - "f28ec28c941042587a4fcb16a30a66d692fe3802"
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
- **Status**: done
- **Files**: `tools/scripts/benchmark/run.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/benchmark --bail` passes and generated Python/WeasyPrint observations retain each seeded pair ID."
- shipped-in: `f28ec28c9410`
- ledger: {"activeMs":80000,"agent":"gpt-5.6-luna","at":"2026-12-14T14:26:36.961Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-4bc865e4-S1/benchmark-pair-ids","wallMs":1092000}
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at f28ec28c9410, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 1/1: (1) Ran once; exit 0, 28 tests passed, 0 failed across 3 files, including the Python/WeasyPrint pair-ID retention cases. — Approved x-4bc865e4 S1 at f28ec28c941042587a4fcb16a30a66d692fe3802: benchmark suite passed 28/28 with exit 0.

## acceptance

- `bun test tools/scripts/benchmark --bail` passes and generated Python/WeasyPrint observations retain each seeded pair ID.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T14:24:30.479Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-4bc865e4-all/benchmark-pair-ids"}
