---
id: x-74c4828b
title: "Bind every published render metric to a distinct verified invocation"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:38:18.073Z
shipped-in:
  - "d105397a8688"
---

# x-74c4828b — Bind every published render metric to a distinct verified invocation

## goal

Reject repeated pair identities and altered resources in the render summaries consumed by the benchmark studio.

## why

The December 31 incremental audit Y00 identified a gap between the raw evidence and chart samples for CPU, memory, scratch space and pair multiplicity.

## non-goals

- Keep the evidence schema, library selection and raw timings unchanged.

## slices

- global_gate: none

### S1 — Match each render observation to exactly one recorded sample
- **Status**: done
- **Files**: `libs/benchmark-contract/artifacts/render-verification.service.ts`, `tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts`
- **Gate**: type
- **Decisions**: Validate measurements strictly against raw sampler fields and test counterexamples alongside an unaltered published artifact.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts` with duplicate pair and altered resource values."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `d105397a8688`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at d105397a8688, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 2/2: (1) The targeted suite rejects duplicate and unsupported pair IDs, mismatched wall-clock sources, invented resource values, missing metrics and output mismatches w… (2) bun run typecheck and bun run validate exited 0. — bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts: 16 pass, 0 fail. Typecheck and validate exited 0; inspected the candidate checks against raw attempt sampler and oracle fields.

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts` with duplicate pair and altered resource values.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":208000,"agent":"gpt-6.3-astra","at":"2026-12-31T07:38:23.339Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-74c4828b-all/render-pairs","wallMs":208000}
