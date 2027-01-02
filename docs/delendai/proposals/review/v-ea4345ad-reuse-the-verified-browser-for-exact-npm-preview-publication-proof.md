---
id: v-ea4345ad
title: "Reuse the verified browser for exact npm Preview publication proof"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:54:53.484Z
---

# v-ea4345ad — Reuse the verified browser for exact npm Preview publication proof

## goal

Remove the redundant second Rust engine build when packaged Preview already consumes the exact checked-out release and same-run npm candidate.

## why

In npm run 52322678962, worker builds, candidate qualification and Preview proved the same release before npm uploaded in 21 seconds. Preview preparation took 372 seconds, including a redundant 69-second source engine compilation after the identical workflow tree had built the engine. A supplied npm receipt is already reused, so this path only needs the exact verified browser and existing archive verification.

## non-goals

- Dropping installer, archive, receipt, worker, browser, JUnit or OIDC verification. Reusing the workflow checkout for historical candidate revisions. Publishing a release as part of this proposal.

## slices

- global_gate: none

### S1 — Reuse exact same-revision engine provisioning in the packaged proof
- **Status**: pending
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Use the already-built workflow engine manager only when the workflow checkout is the exact certified candidate and the same-run npm artifact is provided. Keep offline npm receipt verification and browser provenance tests, check both private cache destinations, and retain the original independent source preparation path for historical revisions or missing artifacts.
- acceptance:
  - "Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` with same-revision and historical supplied artifacts, no-artifact fallback, wrong checksum and occupied cache. Both paths retain the exact offline npm receipt check and the original packaged SDK test command."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`, and `git diff --check`. Compare hosted timing on the next ordinary same-revision release proof without dispatching publication for a benchmark."
- shipped-in: `c7a18c5639fa`
- criterion-evidence: 1 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @2a601fd
- ledger: {"activeMs":324000,"agent":"gpt-6.2-sol","at":"2026-12-28T23:04:04.613Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-ea4345ad-S1/reuse-the-verified-browser-for-exact-npm-preview","wallMs":324000}

## acceptance

- Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts` with same-revision and historical supplied artifacts, no-artifact fallback, wrong checksum and occupied cache. Both paths retain the exact offline npm receipt check and the original packaged SDK test command.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`, and `git diff --check`. Compare hosted timing on the next ordinary same-revision release proof without dispatching publication for a benchmark.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:55:09.538Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-ea4345ad-all-G3/preview-release-reuse-verified-preparation"}
