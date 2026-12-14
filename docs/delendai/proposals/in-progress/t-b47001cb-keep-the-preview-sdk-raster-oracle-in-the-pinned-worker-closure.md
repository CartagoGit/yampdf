---
id: t-b47001cb
title: "Keep the Preview SDK raster oracle in the pinned worker closure"
kind: test
status: in-progress
type: proposal
track: general
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:56:02.427Z
---

# t-b47001cb — Keep the Preview SDK raster oracle in the pinned worker closure

## goal

Make the direct native reference and packaged SDK outputs use the same pinned rendering closure while preserving independent worker invocation, geometry inspection and exact pixel-hash equality.

## why

The hosted v0.22.0 Preview proof has equal page geometry but different exact pixel hashes between the host-rendered direct worker reference and the SDK worker running inside the toolbox. The test currently invokes its reference worker on the host while the SDK execution path runs in the pinned toolbox, so their renderer and system-font closures can differ. The reference must run in the same toolbox closure as SDK execution without using an SDK adapter or relaxing the raster oracle.

## non-goals

- Do not change production render behavior or SDK adapters.
- Do not normalize, threshold, or relax pixel equality.
- Do not claim the exact hosted font substitution without a hosted rerun.

## slices

- global_gate: e2e

### S1 — Render the independent native raster reference inside the pinned toolbox
- **Status**: pending
- **Files**: `apps/preview/tests/sdk-execution.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing runProjectionContainer launch and mount policy with the plan-verified worker and engine. Run a small server-js driver that reads the mounted neutral job, invokes the absolute worker binary directly through stdin, captures a bounded frame, and returns it to the host for parseFrames. The driver must not call or import any SDK adapter. Keep Node 24 host PDF.js rasterization, exact per-page pixel SHA-256 equality, geometry inspection, SDK provenance checks, and all operation coverage unchanged.
- acceptance:
  - "`apps/preview/tests/sdk-execution.spec.ts`: the independent direct worker PDF is generated inside the same pinned toolbox image, with the exact plan worker and engine; geometry and pixel hashes still match all real SDK outputs exactly."
  - "`bun test apps/preview/tests/sdk-execution.spec.ts --bail` in `.github/workflows/preview-sdk-proof.yml` passes with the exact package proof plan for render, repeat, and heterogeneous renderBatch."
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4

## acceptance

- `apps/preview/tests/sdk-execution.spec.ts`: the independent direct worker PDF is generated inside the same pinned toolbox image, with the exact plan worker and engine; geometry and pixel hashes still match all real SDK outputs exactly.
- `bun test apps/preview/tests/sdk-execution.spec.ts --bail` in `.github/workflows/preview-sdk-proof.yml` passes with the exact package proof plan for render, repeat, and heterogeneous renderBatch.
