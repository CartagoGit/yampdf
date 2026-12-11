---
id: x-e7c563e4
title: "Build the native worker before running Preview CI"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T03:40:31.069Z
---

# x-e7c563e4 — Build the native worker before running Preview CI

## goal

Preview CI provisions the native YamPdf worker and library before any coverage executes, even on a cold runner.

## why

Protected v0.9.0 PR #28 at be10a2a3 failed ten server projection tests with the toolbox startup diagnostic in job 149717078216, while the same exact candidate passed on push. The job built the toolbox and fetched the engine but did not explicitly build the native worker. Projection mounts the release worker and Docker cannot start when that bind source is absent. Worker availability must follow successful build steps rather than previous Cargo cache contents or test order.

## non-goals

- Keep the Preview test set, release gate, and projection Docker isolation settings intact.
- Do not introduce a second build command, toolbox image, or production deployment.

## slices

- global_gate: none

### S1 — Provision the existing release worker ahead of all Preview tests
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`
- **Gate**: e2e
- **Decisions**: Use the same bun run build entry point as the existing hosted core and binding jobs. Place it before the Preview suite so the load-before-run contract remains explicit under warm and cold caches.
- acceptance:
  - "`bun run build` produces the native worker and library before the Preview suite in the hosted workflow."
  - "`bun test apps/preview/tests/projection.spec.ts --timeout 60000 --bail` validates the original server projection behavior with the provisioned native worker."
  - "`bun run validate` passes and the protected PR reruns every required check on the corrected candidate."
- criterion-evidence: 2 fail apps/preview/tests/projection.spec.ts @fdb799e
- ledger: {"activeMs":48454,"agent":"gpt-6.2-sol","at":"2026-12-11T03:45:29.454Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e7c563e4-S1/provision-preview-worker","wallMs":48454}
- shipped-in: `e8c9161bcfef`

## acceptance

- `bun run build` produces the native worker and library before the Preview suite in the hosted workflow.
- `bun test apps/preview/tests/projection.spec.ts --timeout 60000 --bail` validates the original server projection behavior with the provisioned native worker.
- `bun run validate` passes and the protected PR reruns every required check on the corrected candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T03:40:34.458Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e7c563e4-all/build-preview-native-worker"}
