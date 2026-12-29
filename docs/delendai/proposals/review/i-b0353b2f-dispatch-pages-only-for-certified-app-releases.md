---
id: i-b0353b2f
title: "Dispatch Pages only for certified app releases"
kind: infra
status: review
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:06:19.316Z
---

# i-b0353b2f — Dispatch Pages only for certified app releases

## goal

Trigger the Docs and Pages release delivery chain from a new certified release ledger transition on develop, with exact identity checks, deduplication, and manual recovery preserved.

## why

Hourly project-wide Pages refreshes deploy unchanged app content and can race or repeat release delivery. Event-driven delivery should run only when an app version or relevant public receipt changes.

## non-goals

- Do not execute or authorize live deployments during development.
- Do not change unrelated workflows or package publication workflows.

## slices

- global_gate: none

### S1 — Add validated release-triggered Pages handoff
- **Status**: review
- **Files**: `.github/workflows/pages-release.yml`, `.github/workflows/docs.yml`, `.github/workflows/pages.yml`, `tools/scripts/ci/pages-release.script.ts`, `tools/scripts/ci/pages-release.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Use the develop release ledger transition as the event source; ignore commits without a new lastRelease identity or relevant app/public receipt change.
Dispatch docs.yml on main with the exact release tag and ledger SHA; dispatch pages.yml on develop only after confirming the matching Docs run succeeded.
Validate source repository, branch, exact revisions, and bounded run history; preserve existing manual workflow_dispatch recovery.
- acceptance:
  - "`bun test tools/scripts/ci/pages-release.spec.ts` verifies first transition, app-version changes, relevant receipt changes, unchanged releases, duplicate events, and stale identity rejection."
  - "`bun tools/scripts/ci/workflows.script.ts` passes the workflow structure and YAML checks."
  - "`bun run validate` passes the project validation gate."
- shipped-in: `6e96e7891ac2`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/ci/pages-release.spec.ts` verifies first transition, app-version changes, relevant receipt changes, unchanged releases, duplicate events, and stale identity rejection.
- `bun tools/scripts/ci/workflows.script.ts` passes the workflow structure and YAML checks.
- `bun run validate` passes the project validation gate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1236428,"agent":"gpt-6-luna","at":"2026-12-29T21:06:28.898Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/i-b0353b2f-all-G2/pages-release","wallMs":1854428}
