---
id: x-bce35054
title: "Bind render benchmark samplers to their planned participant and invocation clock"
kind: fix
status: review
type: proposal
track: benchmarks
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T01:59:05.978Z
---

# x-bce35054 — Bind render benchmark samplers to their planned participant and invocation clock

## goal

Reject render summaries whose sampler identity or elapsed time contradicts the verified participant plan or retained invocation.

## why

The official render fixture and retained raw map currently admit swapped sampler participants, arbitrary or absent versions and inconsistent attempt wallMs. The real runner emits a pinned participant/version and copies its apiWallMs to attempt.wallMs.

## non-goals

- No benchmark execution, result regeneration, public publication, guide documentation or Ruby changes.

## slices

- global_gate: none

### S1 — Share invocation sampler identity and clock validation across merge and render evidence
- **Status**: review
- **Files**: `libs/benchmark-contract/artifacts/verify.service.ts`, `libs/benchmark-contract/artifacts/render-verification.service.ts`, `new:libs/benchmark-contract/artifacts/sampler-verification.helper.ts`, `tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Extract merge sampler identity and clock checks into one helper, reuse it for render, and preserve the existing metrics and oracle checks. Match real Python apiWallMs-only sampler receipts and explicit invocation wallMs; test both participants with independently retained raw and consistently substituted raw/summary evidence.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts tools/scripts/benchmark-artifacts/tests/refresh.spec.ts --bail`; reject participant/version substitutions, missing versions, and inconsistent or missing invocation clocks for both render participants while admitting the real apiWallMs format."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`."
- shipped-in: `5902c0496035`
- review-state: in_review
- review-implementer: gpt-6.1-sol

## acceptance

- Run `bun test tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts tools/scripts/benchmark-artifacts/tests/refresh.spec.ts --bail`; reject participant/version substitutions, missing versions, and inconsistent or missing invocation clocks for both render participants while admitting the real apiWallMs format.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":498000,"agent":"gpt-6.1-sol","at":"2027-01-02T01:59:12.370Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-bce35054-all/render-sampler-integrity","wallMs":6352000}
