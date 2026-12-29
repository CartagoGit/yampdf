---
id: i-b0353b2f
title: "Dispatch Pages only for certified app releases"
kind: infra
status: ready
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
- **Status**: pending
- **Files**: `new:.github/workflows/pages-release.yml`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/ci/pages-release.spec.ts`
- **Gate**: type
- **Decisions**: Use the develop release ledger transition as the event source; ignore commits without a new lastRelease identity or relevant app/public receipt change.
Dispatch docs.yml on main with the exact release tag and ledger SHA; dispatch pages.yml on develop only after confirming the matching Docs run succeeded.
Validate source repository, branch, exact revisions, and bounded run history; preserve existing manual workflow_dispatch recovery.
- acceptance:
  - "`bun test tools/scripts/ci/pages-release.spec.ts` verifies first transition, app-version changes, relevant receipt changes, unchanged releases, duplicate events, and stale/mismatched identity rejection."
  - "`bun run validate` passes the workflow structure and YAML checks."

## acceptance

- `bun test tools/scripts/ci/pages-release.spec.ts` verifies first transition, app-version changes, relevant receipt changes, unchanged releases, duplicate events, and stale/mismatched identity rejection.
- `bun run validate` passes the workflow structure and YAML checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-29T21:06:28.898Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/i-b0353b2f-all-G2/pages-release"}
