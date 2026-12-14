---
id: x-0d425d93
title: "Fingerprint all benchmark execution helpers before refresh deduplication"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:22:34.791Z
---

# x-0d425d93 — Fingerprint all benchmark execution helpers before refresh deduplication

## goal

Make the benchmark refresh plan key change whenever a measured participant, oracle, package admission, or runner input changes, so an idempotency check cannot preserve a stale comparison.

## why

The current runner digest omits Python participant and raster oracle helper sources. Refresh can therefore skip remeasurement after an omitted helper changes, leaving the last snapshot silently tied to obsolete execution behavior.

## non-goals

- Do not edit or delete historical benchmark manifests, samples, receipts, or retained artifacts.
- Do not write to package registries or publish benchmark data.
- Do not change participant pair identifiers or the Studio projection in this slice.

## slices

- global_gate: none

### S1 — Bind benchmark plan identity to every runner input
- **Status**: review
- **Files**: `tools/scripts/benchmark-artifacts/refresh.script.ts`, `new:tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Keep the runner input inventory explicit and sorted. Hash every measured helper and verification dependency used by the benchmark runner; do not mutate historical evidence.
- acceptance:
  - "`bun test tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts --bail` proves changing participant and raster-oracle helper inputs changes runnerDigest and the resulting benchmark plan key, while identical inputs remain stable."
  - "`bun run typecheck` exits 0."
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts @7c688da
- ledger: {"activeMs":72949,"agent":"gpt-6-luna","at":"2026-12-14T14:26:54.949Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-0d425d93-S1/fingerprint-all-benchmark-execution-helpers","wallMs":72949}
- shipped-in: `b24beb7dd07a`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts @7c688da

## acceptance

- `bun test tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts --bail` proves changing participant and raster-oracle helper inputs changes runnerDigest and the resulting benchmark plan key, while identical inputs remain stable.
- `bun run typecheck` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T14:22:39.926Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-0d425d93-all-G2/work"}
