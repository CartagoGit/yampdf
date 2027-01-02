---
id: x-ad257c9d
title: "Keep live and replayed benchmark raster decisions identical and explain rejected comparisons"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:15:29.857Z
shipped-in:
  - "2f88f08bf39ea6a71de557ba5116b9f0619104c7"
---

# x-ad257c9d — Keep live and replayed benchmark raster decisions identical and explain rejected comparisons

## goal

Prevent a mismatched raster pair from entering the published comparisons and make strict visual exclusions reproducible.

## why

A real ticket rendered at slightly different pixel dimensions and the runner did not preserve the dimensions in the retained rejection. A reconstructed receipt could pass the offline check without equal raster dimensions.

## non-goals

- Do not adjust pixel thresholds, replace failed comparisons, render at different scales or expose user inputs.

## slices

- global_gate: none

### S1 — Use one raster verdict and retain bounded diagnostic details
- **Status**: done
- **DependsOn**: [f-c7c9453f]
- **Files**: `libs/benchmark-contract/render-geometry.service.ts`, `libs/benchmark-contract/artifacts/render-verification.service.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Share the decision between runner and verifier. Retain the raster dimensions and bounded missing synthetic markers without raw untrusted output.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests tools/scripts/benchmark/tests` and prove unequal raster pairs are rejected even after rebuilding all evidence references."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `bde82e7736bb`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 2f88f08bf39e, validate exit 0 and tests 269/269 claimed, no recorded run cited; acceptance 2/2: (1) 269 tests passed, including rejection of mismatched raster dimensions and negative metrics across regenerated evidence references. (2) bun run typecheck and bun run validate passed; typecheck completed with tsc --noEmit. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer06-retest.log plus validated db923be67

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests tools/scripts/benchmark/tests` and prove unequal raster pairs are rejected even after rebuilding all evidence references.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":291628,"agent":"gpt-6.3-astra","at":"2026-12-31T03:15:37.570Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-ad257c9d-all/raster-replay","wallMs":944628}
