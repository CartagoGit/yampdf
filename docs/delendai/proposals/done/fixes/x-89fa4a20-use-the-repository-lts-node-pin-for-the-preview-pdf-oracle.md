---
id: x-89fa4a20
title: "Use the repository LTS Node pin for the Preview PDF oracle"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:23:42.633Z
shipped-in:
  - "d8ba9db40662"
---

# x-89fa4a20 — Use the repository LTS Node pin for the Preview PDF oracle

## goal

Run the packaged SDK Preview verification with a host PDF.js raster oracle that can execute its selected package tests.

## why

Hosted run 49224844542 at 311212da passed release evidence, package preparation and the browser suite, then the SDK raster oracle failed under Node 18.20.8 because PDF.js 6.5.438 uses Promise.withResolvers and process.getBuiltinModule. The Preview proof workflow should use the existing LTS Node pin for its host-side oracle. The SDK's minimum Node 18 package tests and the pinned toolbox execution environments remain separate evidence.

## non-goals

- Changing the public SDK Node requirement or the tested SDK/runtime artifacts.
- Changing registry or Pages publication behavior.

## slices

- global_gate: none

### S1 — Use the existing LTS setup file for the host raster oracle
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`
- **Gate**: type
- **Decisions**: Use .github/.node-lts-version, already used by the release and nightly jobs. Keep the dedicated workflow read-only and keep the SDK tests executing within the pinned toolbox. Verify the YAML and rerun the hosted package SDK proof for project v0.22.0 / promotion 49.
- acceptance:
  - "`bun run validate` passes with the dedicated Preview workflow reading the repository LTS pin."
  - "`bun test apps/preview/tests/sdk-execution.spec.ts --bail` with exact installed package proof and the repository LTS host Node runs real PDF.js raster comparison."
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @a087b06
- ledger: {"activeMs":53327,"agent":"gpt-6-luna","at":"2026-12-14T06:27:09.327Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-89fa4a20-S1/preview-oracle-node-lts","wallMs":53327}
- shipped-in: `d8ba9db40662`
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @a087b06
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @a087b06
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @a087b06
- review-log: approved by mai-code-2-flash — verified at d8ba9db40662, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g39, worker provisioned): exit 0 with verdict "validate: PASS". The dedicated workfl… (2) Ran exactly as declared with the workflow's proof environment (YAMPDF_SDK_EXECUTION_PROOF=package, YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/preview-sdk-rel… — All gates executed in the review worktree at the tree containing delivery d8ba9db40662 (ancestor of HEAD). Non-goals hold: only the workflow's node-version-file line changed, no test behavior altered, the proof runs offline (network-none toolbox) from locally staged package artifacts.

## acceptance

- `bun run validate` passes with the dedicated Preview workflow reading the repository LTS pin.
- `bun test apps/preview/tests/sdk-execution.spec.ts --bail` with exact installed package proof and the repository LTS host Node runs real PDF.js raster comparison.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T06:23:48.070Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-89fa4a20-all-G2/preview-oracle-node-lts"}
