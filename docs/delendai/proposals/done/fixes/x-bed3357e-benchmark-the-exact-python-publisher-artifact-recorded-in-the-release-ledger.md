---
id: x-bed3357e
title: "Benchmark the exact Python publisher artifact recorded in the release ledger"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:01:02.230Z
shipped-in:
  - "94b1d8d498e9a41be67fea518f74fd6d786195f6"
---

# x-bed3357e — Benchmark the exact Python publisher artifact recorded in the release ledger

## goal

Use the verified Python wheel version, hash, commit and workflow attempt for the hosted comparison.

## why

A search restricted to standalone registry candidates missed the reusable publisher workflow and selected 0.18.0 after 0.18.1 shipped.

## non-goals

- Never replace a missing artifact with an older release or alter published packages.

## slices

- global_gate: none

### S1 — Select the Python benchmark source by receipt
- **Status**: done
- **Files**: `.github/workflows/benchmarks.yml`, `new:tools/scripts/benchmark-artifacts/tests/python-release-source.spec.ts`
- **Gate**: type
- **Decisions**: Read the admitted release directly, bind the wheel to its public hash and show unavailable when unavailable.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests/python-release-source.spec.ts` against valid and mismatched ledger inputs."
- shipped-in: `8399208e1278`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 94b1d8d498e9, validate exit 0 and tests 269/269 claimed, no recorded run cited; acceptance 1/1: (1) bun test passed 2 Python release-source cases, including valid ledger and mismatch/fallback rejection. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer06-retest.log plus verified local gates on db923be67

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests/python-release-source.spec.ts` against valid and mismatched ledger inputs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":151576,"agent":"gpt-6.3-astra","at":"2026-12-29T23:01:10.020Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-bed3357e-all/python-benchmark-source","wallMs":151576}
