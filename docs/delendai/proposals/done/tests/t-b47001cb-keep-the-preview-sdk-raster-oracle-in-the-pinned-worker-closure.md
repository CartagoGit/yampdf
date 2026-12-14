---
id: t-b47001cb
title: "Keep the Preview SDK raster oracle in the pinned worker closure"
kind: test
status: done
type: proposal
track: general
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T06:56:02.427Z
shipped-in:
  - "a3818126ee10"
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
- **Status**: done
- **Files**: `apps/preview/tests/sdk-execution.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing runProjectionContainer launch and mount policy with the plan-verified worker and engine. Run a small server-js driver that reads the mounted neutral job, invokes the absolute worker binary directly through stdin, captures a bounded frame, and returns it to the host for parseFrames. The driver must not call or import any SDK adapter. Keep Node 24 host PDF.js rasterization, exact per-page pixel SHA-256 equality, geometry inspection, SDK provenance checks, and all operation coverage unchanged.
- acceptance:
  - "`apps/preview/tests/sdk-execution.spec.ts`: the independent direct worker PDF is generated inside the same pinned toolbox image, with the exact plan worker and engine; geometry and pixel hashes still match all real SDK outputs exactly."
  - "`bun test apps/preview/tests/sdk-execution.spec.ts --bail` in `.github/workflows/preview-sdk-proof.yml` passes with the exact package proof plan for render, repeat, and heterogeneous renderBatch."
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- ledger: {"activeMs":285693,"agent":"gpt-6-luna","at":"2026-12-14T07:17:48.693Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/t-b47001cb-S1/preview-raster-oracle-s1","wallMs":285693}
- shipped-in: `a3818126ee10`
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- criterion-evidence: 2 pass apps/preview/tests/sdk-execution.spec.ts @90ea6e4
- review-log: approved by gpt-5.6-luna — verified at a3818126ee10, validate exit 0 and tests 75/75 claimed, no recorded run cited; acceptance 2/2: (1) Exact a3818126e direct worker runs inside the pinned projection toolbox with the plan worker and engine; local proof and hosted run 49234429847 show strict geo… (2) Hosted 49234429847 full proof records 75 pass, 0 fail, 1049 assertions on Node 24.24.0, including render, repeat, heterogeneous renderBatch, and cancellation. — Independent exact-code review and hosted receipt review complete; production untouched. Scope is certified by hosted evidence; no additional cross-platform gap in this slice.

## acceptance

- `apps/preview/tests/sdk-execution.spec.ts`: the independent direct worker PDF is generated inside the same pinned toolbox image, with the exact plan worker and engine; geometry and pixel hashes still match all real SDK outputs exactly.
- `bun test apps/preview/tests/sdk-execution.spec.ts --bail` in `.github/workflows/preview-sdk-proof.yml` passes with the exact package proof plan for render, repeat, and heterogeneous renderBatch.
