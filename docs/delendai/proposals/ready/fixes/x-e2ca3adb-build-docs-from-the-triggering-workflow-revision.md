---
id: x-e2ca3adb
title: "build Docs from the triggering workflow revision"
kind: fix
status: ready
type: proposal
track: docs
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:32:12.249Z
---

# x-e2ca3adb — build Docs from the triggering workflow revision

## goal

Ensure workflow_run Docs builds checkout the exact successful triggering head SHA rather than the default branch tip.

## why

The docs workflow is triggered by completed package/benchmark runs but checkout without ref follows the default branch, so the uploaded artifact can differ from the run whose provenance is being certified.

## non-goals

- No Pages deployment changes
- No build action or permissions changes
- No workflow trigger expansion

## slices

- global_gate: none

### S1 — exact workflow_run checkout
- **Status**: pending
- **Files**: `.github/workflows/docs.yml`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` passes and the docs workflow checkout selects workflow_run.head_sha for workflow_run events while retaining github.sha for manual dispatch."

## acceptance

- `bun run validate` passes and the docs workflow checkout selects workflow_run.head_sha for workflow_run events while retaining github.sha for manual dispatch.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T22:32:18.872Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-e2ca3adb-all/docs-workflow-exact-head"}
