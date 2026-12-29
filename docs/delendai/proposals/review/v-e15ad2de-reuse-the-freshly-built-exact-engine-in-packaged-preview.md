---
id: v-e15ad2de
title: "Reuse the freshly built exact engine in packaged Preview"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T01:48:37.087Z
---

# v-e15ad2de — Reuse the freshly built exact engine in packaged Preview

## goal

Remove the redundant native engine build in the detached exact checkout used for packaged Preview without changing SDK or browser proof coverage.

## why

GitHub run 52421001045 compiled the full native artifacts in 101 seconds and then recompiled the same source engine for 70 seconds during its 387-second SDK preparation. The outer application tests still require a native library, worker and engine manager.

## non-goals

- Changing public package bytes or registry jobs, skipping Chromium pin verification, or accepting a binary from another source revision or workflow run.

## slices

- global_gate: none

### S1 — Reuse one freshly built native engine only between two clean exact checkouts
- **Status**: review
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/prepare-npm-candidate.script.ts`, `tools/scripts/package/prepare-npm-candidate.spec.ts`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Require both checked-out Git revisions to equal the certified source, a regular host engine built in the same job, digest checks before and after staging, and initially absent destinations. The detached candidate still runs its own Chromium verification, frozen dependency installation and installed-package smoke. Historical source, ordinary publisher and local package commands retain the current cold default.
- acceptance:
  - "Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/ci/preview-sdk-workflow.spec.ts` with exact, historical, pre-existing, missing and corrupt engine fixtures. Confirm no skipped verification or package regeneration for an admitted tarball."
  - "Run `bun run validate` and `bun run typecheck`. Compare successful exact hosted SDK preparation with the 387-second baseline and retain the actual browser and package proof receipts."
- shipped-in: `c7299295f09e`
- ledger: {"activeMs":295993,"agent":"gpt-6.2-sol","at":"2026-12-29T02:22:06.993Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-e15ad2de-S1/reuse-the-freshly-built-exact-engine-in-packaged","wallMs":295993}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/prepare-npm-candidate.spec.ts,tools/scripts/ci/preview-sdk-workflow.spec.ts @59508fb

## acceptance

- Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/ci/preview-sdk-workflow.spec.ts` with exact, historical, pre-existing, missing and corrupt engine fixtures. Confirm no skipped verification or package regeneration for an admitted tarball.
- Run `bun run validate` and `bun run typecheck`. Compare successful exact hosted SDK preparation with the 387-second baseline and retain the actual browser and package proof receipts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T01:48:45.374Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-e15ad2de-all/avoid-duplicate-preview-engine-build"}
