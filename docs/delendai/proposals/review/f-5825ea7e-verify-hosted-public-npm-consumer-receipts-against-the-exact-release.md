---
id: f-5825ea7e
title: "Verify hosted public npm consumer receipts against the exact release"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:59:49.997Z
---

# f-5825ea7e — Verify hosted public npm consumer receipts against the exact release

## goal

Make successful native npm qualification reproducible from the canonical GitHub workflow attempt and record the observed platform coverage.

## why

The first five-platform npm verification depends on an untracked script tied to v0.51.0. Qualification of later package versions needs the same exact, independently replayable verification and clear coverage limits.

## non-goals

- Publishing a registry package, changing the supported platforms or advancing the lifecycle.

## slices

- global_gate: none

### S1 — Admission of exact native npm receipts and recorded coverage
- **Status**: review
- **Files**: `new:tools/scripts/package/public-npm-hosted-proof.script.ts`, `new:tools/scripts/package/public-npm-hosted-proof.spec.ts`, `tools/scripts/release/engine/registry-workflow-artifact.service.ts`, `docs/delendai/evidence/public-distribution-matrix.md`
- **Gate**: type
- **Decisions**: Verify a specific successful canonical workflow attempt against its immutable head, project and component tags, ledger identity, managed renderer manifest and native target inventory. Reuse shared digest and bounded ZIP member validation. Publish only reproducible evidence in the repository.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-hosted-proof.spec.ts tools/scripts/package/ruby-hosted-admission.spec.ts` and `bun run validate`."
  - "Run `bun tools/scripts/package/public-npm-hosted-proof.script.ts --tag=v0.51.0 --run=52308988371 --attempt=1 --head=e8b6586be9cf4ba3497f2c58c41bad1549a14156` against all five public native job artifacts."
- shipped-in: `729d0f7c4126`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-npm-hosted-proof.spec.ts tools/scripts/package/ruby-hosted-admission.spec.ts` and `bun run validate`.
- Run `bun tools/scripts/package/public-npm-hosted-proof.script.ts --tag=v0.51.0 --run=52308988371 --attempt=1 --head=e8b6586be9cf4ba3497f2c58c41bad1549a14156` against all five public native job artifacts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":205136,"agent":"gpt-6.2-sol","at":"2026-12-28T13:59:56.864Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-5825ea7e-all/verify-hosted-npm-receipts","wallMs":205136}
