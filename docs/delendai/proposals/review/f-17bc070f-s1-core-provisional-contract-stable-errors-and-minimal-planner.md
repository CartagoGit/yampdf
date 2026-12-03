---
id: f-17bc070f
title: "S1 core: provisional contract, stable errors and minimal planner"
kind: feat
status: review
type: proposal
track: s1
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T03:37:57.537Z
last-transition-id: e37e6e5d-4891-4d22-ae2a-160078c78ed3
last-correlation-id: e37e6e5d-4891-4d22-ae2a-160078c78ed3
last-transition-from: in-progress
last-transition-at: 2026-12-03T03:50:02.948Z
shipped-in:
  - "25f415a9591d"
---

# f-17bc070f — S1 core: provisional contract, stable errors and minimal planner

## goal

Land the first executable core slice of roadmap S1: a versioned neutral job contract (JSON schema), the stable error code set from docs/planning/03-api-contract.md, and a minimal TypeScript planner over the proven RenderSession with session recycling, input validation and guaranteed cleanup — exercised by real contract tests producing verified PDFs.

## why

S0/S1 spikes proved the engine path and met the batch hypotheses, but there is no executable contract: consumers cannot import a stable API and errors are ad-hoc strings. Roadmap S1 requires minimal core+planner, contract and errors, reproducible render and cleanup with a provisional versioned neutral API. The measured RSS trade-off (719MB at 1000 labels with target reuse) requires session recycling in the planner.

## non-goals

- No Rust core yet — the TS planner is the provisional neutral layer; Rust/C ABI stays ADR-005 P
- No packaging/publishing; workspace-only module
- No compose/imposition (S4), no updater (S7)
- No irreversible API freezing: contract is explicitly provisional v0

## slices

- global_gate: none

### S1 — Neutral contract schema + stable errors
- **Status**: done
- **Files**: `new:core/contract/job.schema.json`, `new:core/contract/errors.ts`, `new:core/contract/index.ts`, `new:core/README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/contract` exits 0 validating schema accept/reject cases and error codes"
- shipped-in: `c64b558fdf39`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 25f415a9591d, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer executed bun test core/contract: 23 pass 0 fail (77 expect calls); schema v0 provisional, 13 stable codes, INVALID_INPUT before engine launch verified — Independent APPROVE S1: contract tests reproduced

### S2 — Minimal planner with session recycling + contract tests
- **Status**: done
- **Files**: `new:core/planner/planner.ts`, `new:core/planner/planner.spec.ts`, `new:core/index.ts`, `package.json`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/planner` exits 0 with real PDF renders, dimension checks, invalid-input errors and zero orphan engines"
- shipped-in: `c64b558fdf39`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 25f415a9591d, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer executed bun test core/planner: 6 pass 0 fail including 100x50mm within 0.2mm, mixed-size batch order preserved, recycleEvery=2 across 5 renders, afte… — Independent APPROVE S2: planner tests reproduced with real PDFs

## acceptance

- `bun test core/contract` exits 0 validating schema accept/reject cases and error codes
- `bun test core/planner` exits 0 with real PDF renders, dimension checks, invalid-input errors and zero orphan engines
