---
id: f-6318f7f0
title: "Refresh verified public Composer benchmarks against pinned FPDI and FPDF"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:33:45.712Z
---

# f-6318f7f0 — Refresh verified public Composer benchmarks against pinned FPDI and FPDF

## goal

Include a paired PHP merge measurement in the verified public benchmark dataset using the certified Packagist release and matching worker.

## why

Only the standalone PHP candidate runner supports these participants. Refresh, offline admission and CI currently omit Composer.

## non-goals

- No publication or deployment. No PHP rendering claims or mixing local and hosted timings.

## slices

- global_gate: none

### S1 — Refresh verified public Composer benchmarks against pinned FPDI and FPDF
- **Status**: review
- **Files**: `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `tools/scripts/benchmark-artifacts/README.md`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `libs/benchmark-contract/artifacts/verify.service.ts`, `.github/workflows/benchmarks.yml`
- **Gate**: type
- **Decisions**: Use the recorded public Composer source commit and compatible release worker, locked Setasign packages, independent qpdf checks, verified plan and retained lane attempts.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts` and verify a local PHP smoke artifact with the existing toolbox."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `e512c6625c23`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts` and verify a local PHP smoke artifact with the existing toolbox.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":527255,"agent":"gpt-6.3-astra","at":"2026-12-30T18:33:51.220Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-6318f7f0-all/php-benchmark","wallMs":527255}
