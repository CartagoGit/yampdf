---
id: x-39ad12f6
title: "Bind release promotion to relevant exact native consumer certification"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T08:39:20.191Z
---

# x-39ad12f6 — Bind release promotion to relevant exact native consumer certification

## goal

Require successful native consumer evidence for changed native SDK/runtime release inputs, while retaining the existing exact six-surface PR certification and avoiding redundant platform work for unchanged inputs.

## why

At 4ea67abe the standalone native-consumer workflow 50596851798 was the only executed proof exposing the Windows Java Path.of incompatibility after an atomically published file merge. An earlier six-surface PR run passed and a cumulative run 50597705674 also passed before the Windows fix. The corrected exact consumer run 50598171455 passed all five platforms including installed Windows JDK17 with real destination identity. The release helper currently verifies only the exact pr.yml candidate certification, so this extra evidence was enforced manually. Java workflow also overwrites java.log with the environment-only smoke after installed smoke; Actions logs retain both, but the per-platform artifact loses the earlier detailed log. Protect future promotions mechanically with a shared native-consumer input fingerprint and strict workflow/job/attempt/coverage evidence; do not make historical release retries depend on newly introduced evidence.

## non-goals

- Do not publish to any registry or deploy while developing certification.
- Do not repeat five platform jobs when a retained compatible exact proof covers the same relevant input fingerprint; do not weaken the existing six-surface PR gate.
- Do not claim all SDK/platform combinations are covered by the native consumer smoke; retain exact actual job coverage.

## slices

- global_gate: none

### S1 — Preserve exact native consumer evidence and source fingerprint
- **Status**: pending
- **Files**: `.github/workflows/native-consumer.yml`, `new:tools/scripts/ci/native-consumer-certification.service.ts`, `new:tools/scripts/ci/native-consumer-certification.script.ts`, `new:tools/scripts/ci/native-consumer-certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Define the platform jobs and relevant runtime/worker/SDK/toolbox/proof source paths from one checked contract, deriving registry inputs rather than keeping drifting subsets. Keep native-consumer workflow path trigger coverage mechanically checked; preserve separate installed vs environment Java receipts. Produce an immutable machine-readable per-platform receipt tied to exact source SHA, run/attempt, platform, relevant fingerprint, executed key checks and job output identity. Reject missing/skipped/cancelled/mutated/wrong-platform artifacts and windows_only dispatch as five-platform evidence. Preserve current workflow jobs and use existing artifact upload, with historical receipts explicitly recognized as insufficient for newly enabled gate rather than forged or backfilled. Use one toolbox and existing free CI capacity.
- acceptance:
  - "Run `bun test tools/scripts/ci/native-consumer-certification.spec.ts --bail`; prove source fingerprint changes for real runtime/worker/SDK/test dependency changes, stable unrelated docs-only inputs, exact required five-platform coverage, and refusal of wrong source SHA/run attempt/duplicate or missing platform/skipped check/bad artifact."
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`. Execute one actual native-consumer workflow on exact canonical source and verify the platform receipts; report actual covered combinations and any missing evidence."

### S2 — Consume exact relevant native evidence in release promotion
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: Reuse shared S1 evidence verification before guarded open; require exact candidate native-consumer run or strictly verified retained ancestor with identical relevant source fingerprint. Reject failure, pending and insufficient coverage; automatic dispatch only when required proof absent, avoid repeated dispatch on retry. Do not change release PR exact-head certification checks. Existing historical finish/registry-candidate paths must continue honoring the tagged workflow's original requirements, without synthesizing retroactive proof. One release policy sentence explains the new mechanical evidence requirement and exact supported fallback. If candidate only changes irrelevant release surfaces and retained proof is exact fingerprint, do not schedule extra platform jobs.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; prove promotion rejected for the actual reproduced Windows-style failed or incomplete native result, accepted only correct exact proof or verified unchanged fingerprint, and historical finish/registry checks preserved."
  - "Run `bun run typecheck` and `bun run validate`; exercise read-only dry-run with actual hosted exact candidate evidence and no registry publication or deployment."

## acceptance

- Run `bun test tools/scripts/ci/native-consumer-certification.spec.ts --bail`; prove source fingerprint changes for real runtime/worker/SDK/test dependency changes, stable unrelated docs-only inputs, exact required five-platform coverage, and refusal of wrong source SHA/run attempt/duplicate or missing platform/skipped check/bad artifact.
- Run `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`. Execute one actual native-consumer workflow on exact canonical source and verify the platform receipts; report actual covered combinations and any missing evidence.
- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; prove promotion rejected for the actual reproduced Windows-style failed or incomplete native result, accepted only correct exact proof or verified unchanged fingerprint, and historical finish/registry checks preserved.
- Run `bun run typecheck` and `bun run validate`; exercise read-only dry-run with actual hosted exact candidate evidence and no registry publication or deployment.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T08:39:25.501Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-39ad12f6-all/work"}
