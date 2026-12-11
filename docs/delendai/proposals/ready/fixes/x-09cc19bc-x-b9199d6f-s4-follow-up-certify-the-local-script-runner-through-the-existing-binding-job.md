---
id: x-09cc19bc
title: "x-b9199d6f S4 follow-up: Certify the local script runner through the existing binding job"
kind: fix
status: ready
type: proposal
track: ci
date: 2026-12-11
follows: x-b9199d6f S4
---

# x-09cc19bc — x-b9199d6f S4 follow-up: Certify the local script runner through the existing binding job

## goal

Deliver x-b9199d6f S4, which was added while x-b9199d6f was in review:

- The runner-only scenario in `bun tools/scripts/ci/workflows.script.ts` selects bindings-tier1 and the binding job runs `bun test apps/yampdf/tests/ --timeout 60000` after provisioning the existing core and engine.: S4 was added while x-b9199d6f was in review

## why

A proposal in review never returns to work: x-b9199d6f S4 is delegated here (follow-up), so the rest of x-b9199d6f is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-b9199d6f: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify the local script runner through the existing binding job
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The runner-only scenario in `bun tools/scripts/ci/workflows.script.ts` selects bindings-tier1 and the binding job runs `bun test apps/yampdf/tests/ --timeout 60000` after provisioning the existing core and engine. — proven by a spec `delendai work deliver` runs"

## acceptance

- The runner-only scenario in `bun tools/scripts/ci/workflows.script.ts` selects bindings-tier1 and the binding job runs `bun test apps/yampdf/tests/ --timeout 60000` after provisioning the existing core and engine.
