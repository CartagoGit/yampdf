---
id: x-1d61f39b
title: "Select a scoped Chromium sandbox mode for hosted Docs rendering"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:22:47.451Z
---

# x-1d61f39b — Select a scoped Chromium sandbox mode for hosted Docs rendering

## goal

Run the Docs browser suite and static build with the pinned worker browser on hosted Linux without changing its host confinement.

## why

Docs native gallery rendering fails during browser startup while Preview passes with its hosted CI browser profile.

## non-goals

- No product sandbox changes, host policy changes, or skipped renderer tests.

## slices

- global_gate: none

### S1 — Probe browser sandbox support before both native Docs render steps
- **Status**: review
- **Files**: `.github/actions/build-docs/action.yml`, `new:tools/scripts/ci/docs-render-workflow.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/ci/docs-render-workflow.spec.ts` and the real Docs native gallery browser test with the cached pinned engine."
- shipped-in: `7ec4a83d190d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/ci/docs-render-workflow.spec.ts` and the real Docs native gallery browser test with the cached pinned engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-30T17:22:53.663Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1d61f39b-all/work"}
