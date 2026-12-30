---
id: v-16301e07
title: "Overlap cold toolbox and Rust builds in packaged Preview verification"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T04:39:10.432Z
---

# v-16301e07 — Overlap cold toolbox and Rust builds in packaged Preview verification

## goal

Shorten the npm release critical path without bypassing candidate checks or using shared caches in the publisher.

## why

The hosted Preview step currently builds the standalone Docker context and native Cargo artifacts in series even though their inputs and outputs are disjoint.

## non-goals

- No additional runners, credentials, cache restores or skipped proofs.

## slices

- global_gate: none

### S1 — Build independent prerequisites on the same runner
- **Status**: review
- **DependsOn**: [v-ea4345ad, x-326551df, v-e15ad2de]
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Wait for both builds before browser provisioning. Require either failure to abort the step.
- acceptance:
  - "Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` with overlap and both failure scenarios."
- shipped-in: `e6403c2cead7`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` with overlap and both failure scenarios.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":91000,"agent":"gpt-6.3-astra","at":"2026-12-30T04:39:17.382Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-16301e07-all-G4/parallel-preview-builds","wallMs":91000}
