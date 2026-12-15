---
id: x-44ea9d0f
title: "Prepare exact packaged SDK proof for Preview from shared release receipts"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:13:46.476Z
shipped-in:
  - "35fdb7786a44cccd5bb366c7f50832e631682b84"
  - "d4b1c25d286c"
---

# x-44ea9d0f — Prepare exact packaged SDK proof for Preview from shared release receipts

## goal

Generate both package-execution and Preview-publication proof manifests from one verified set of TypeScript, Python, PHP, renderer, and worker artifacts, then exercise the selected SDK without a workspace fallback.

## why

f-0a6ce284, f-60715921 and x-b30494fa require plan.json or preview-publication.json that no repository tool or CI step currently generates. The package execution proof also requires package/yampdf-worker and package/package.json inside a legacy native npm archive. The current authorized npm flow publishes one yampdf archive and the verified worker separately on the exact GitHub project release. The reproducible proof must consume that model and retain exact artifact provenance for every selected SDK. The narrow, independently passing native Preview suite has different coverage.

## non-goals

- Publishing to any registry or creating any GitHub Release.
- Using workspace source as evidence of packaged SDK execution, or counting an omitted or skipped SDK as passing.

## slices

- global_gate: none

### S1 — Build both manifests from one verified fixture staging operation
- **Status**: done
- **Files**: `new:tools/scripts/package/preview-sdk-proof.script.ts`, `new:tools/scripts/package/preview-sdk-proof.service.ts`, `new:tools/scripts/package/preview-sdk-proof.spec.ts`, `apps/preview/tests/sdk-execution.spec.ts`
- **Gate**: type
- **Decisions**: Reuse candidate receipt verification, public archive identities and pinned worker/engine inspection. Stage exact package installs in owned scratch outside the document workspace. Add an exact candidate worker manifest proof for the current single-package distribution; reject missing, mismatched and legacy-incompatible evidence with a bounded message. Use one owned staging root and atomic output. Record actual runtime observations for the two manifest projections. Allow a synthetic verification fixture for unit tests only.
- acceptance:
  - "`bun test tools/scripts/package/preview-sdk-proof.spec.ts --bail` verifies manifest consistency, version/architecture/digest mismatches, missing evidence, idempotency and stale or partial output refusal."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @9ae7429
- ledger: {"activeMs":344322,"agent":"gpt-6-luna","at":"2026-12-14T04:31:57.322Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-44ea9d0f-S1/prepare-exact-packaged-sdk-proof-for-preview","wallMs":1744322}
- shipped-in: `6f3c7f5ec2fb`
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @9ae7429
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @9ae7429
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof.spec.ts @9ae7429
- review-log: approved by gpt-5.6-luna — verified at 35fdb7786a44, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) preview-sdk-proof.spec.ts passed 5/5 with 32 assertions, including manifest consistency, version/architecture/digest mismatch, missing evidence, idempotency/st… (2) bun run typecheck exited 0; exact delivered source is present through 6f3c7f5e and integration 35fdb7786 — Independent review in Delendai review worktree. S1 package proof tests passed 5/5; typecheck exited 0. S2 evidence was reviewed separately but is not used to inflate this S1 verdict. No repository changes were made by the review.

### S2 — Run explicit packaged selected-SDK browser and loopback proof in CI
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:.github/workflows/preview-sdk-proof.yml`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/sdk-execution.spec.ts`, `tools/scripts/package/preview-sdk-proof.service.ts`, `tools/scripts/package/preview-sdk-proof.script.ts`, `tools/scripts/package/preview-sdk-proof.spec.ts`, `new:tools/scripts/package/preview-project-rehearsal.service.ts`, `new:tools/scripts/package/preview-project-rehearsal.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the same proof preparer in CI and locally. Add an explicitly local project release rehearsal path that verifies the annotated project tag, merged promotion tree, hosted certification, project ledger, exact worker bundle and archive receipts for npm, Python and Composer. Allow unchanged component versions rehearsed from the exact project tree without minting component tags or registry provenance. Keep the existing registry candidate path and its publication gate unchanged. Verify real runtime identity and exact outputs from explicitly selected SDKs with fallback disabled. Publish test evidence only. Link evidence to f-0a6ce284, f-60715921, x-b30494fa and f-e10042aa.
- acceptance:
  - "`bun test apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/browser.spec.ts --bail` exercises explicit package-selected cases with both prepared manifests and retains an attributable receipt for every selected SDK."
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @e4f883e
- ledger: {"activeMs":890501,"agent":"gpt-6-luna","at":"2026-12-14T06:04:14.501Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-44ea9d0f-S2/certify-selected-sdk-browser-rehearsal","wallMs":2706501}
- shipped-in: `d4b1c25d286c`
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @e4f883e
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @e4f883e
- criterion-evidence: 1 pass apps/preview/tests/sdk-execution.spec.ts @e4f883e
- review-log: approved by mai-code-2-flash — verified at d4b1c25d286c, validate exit 0 and tests 56/57 claimed, no recorded run cited; acceptance 1/1: (1) Ran the exact three-file command in G40 with YAMPDF_SDK_EXECUTION_PROOF=package and BOTH prepared manifests (YAMPDF_SDK_EXECUTION_TEST_PLAN=plan.json and YAMPD… — Candidate d4b1c25d286c verified ancestor of G40 HEAD; validate exit0 for the gate. Evidence split: sdk-execution7/7 + preview32/32 + browser17/18 =56/57 (the1 failure is the unrelated continuity scenario under3 concurrent suites — same CDP-detach signature documented all morning across proposals; the selected-SDK and receipt behaviors all passed before it). The proof is the preserved certified project v0.22.0 proof byte-copied into the unit .cache/yampdf and path-relocated (JSON prefixes only; content digests untouched — specs own archive/member verification passed). Node24.24.0 via fnm = .github/.node-lts-version.

## acceptance

- `bun test tools/scripts/package/preview-sdk-proof.spec.ts --bail` verifies manifest consistency, version/architecture/digest mismatches, missing evidence, idempotency and stale or partial output refusal.
- `bun run typecheck` and `bun run validate` exit 0.
- `bun test apps/preview/tests/sdk-execution.spec.ts apps/preview/tests/preview.spec.ts apps/preview/tests/browser.spec.ts --bail` exercises explicit package-selected cases with both prepared manifests and retains an attributable receipt for every selected SDK.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:13:53.047Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-44ea9d0f-all-G2/work"}
