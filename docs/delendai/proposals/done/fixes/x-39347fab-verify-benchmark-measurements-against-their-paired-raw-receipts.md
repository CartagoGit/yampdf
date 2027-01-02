---
id: x-39347fab
title: "Verify benchmark measurements against their paired raw receipts"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:19:41.051Z
shipped-in:
  - "761ceac9d701ae5aee08214d04823b246b308040"
---

# x-39347fab — Verify benchmark measurements against their paired raw receipts

## goal

Admit comparable Studio measurements only when the hosted smoke artifact carries each unique paired invocation, sample, and independent oracle receipt.

## why

Independent review of f-b2fa9836 S4 found that duplicate pair numbers can be projected as comparable and the offline smoke verifier checks digest integrity without verifying that the counterparty summary measurements agree with the retained invocation and oracle receipts.

## non-goals

- Add new benchmark adapters or change the runner input fingerprint.
- Claim comparability for other workloads that do not yet emit pair identities.

## slices

- global_gate: none

### S1 — Validate paired observation identities and receipt concordance
- **Status**: done
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/tests/studio.spec.ts`, `libs/benchmark-contract/artifacts/verify.service.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`
- **Gate**: type
- **Decisions**: Verify one record per expected participant and pair using existing hosted JavaScript receipt names and complete sample metrics, and cross-check each oracle with its retained independently produced receipt. Require unique matched pair IDs even when projecting an older summary. Keep current valid artifacts readable and fail closed for absent or inconsistent receipts. Use fixture mismatches and both actual hosted and local snapshots as evidence.
- acceptance:
  - "`bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts apps/benchmarks/tests/studio.spec.ts --bail` rejects duplicate pairs and divergent sample, raw attempt and independent oracle receipts, and verifies a consistent artifact."
  - "`bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=<retained-artifact>` verifies previously valid hosted and local visual evidence without regenerating either."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @498128a
- ledger: {"activeMs":181684,"agent":"gpt-6-luna","at":"2026-12-14T14:23:50.684Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-39347fab-S1/paired-benchmark-receipts","wallMs":181684}
- shipped-in: `761ceac9d701`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass tools/scripts/benchmark-artifacts/tests/refresh.spec.ts @498128a
- review-log: approved by deepseek-v4.1-flash — verified at 761ceac9d701, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 3/3: (1) Ran once; exit 0, 15 tests passed, 0 failed across both files. (2) Ran once against the retained hosted artifact benchmark-f-b2fa9836-S6-2026-12-14/hosted-artifact; exit 0 and it reported the verified manifest with latestAttem… (3) typecheck exit 0 (after provisioning the worktree's missing JSX dependencies, which caused an initial environmental TS7026); validate: PASS. — Approved x-39347fab S1 at 761ceac9d701: benchmark specs 15/15, retained hosted artifact verified offline, typecheck and validate pass.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/x-39347fab-S1/paired-benchmark-receipts on develop (refs/heads/wip/implement/gpt-6-luna/x-39347fab-S1/paired-benchmark-receipts) (761ceac9d701ae5aee08214d04823b246b308040), opened by deepseek-v4.1-flash

## acceptance

- `bun test tools/scripts/benchmark-artifacts/tests/refresh.spec.ts apps/benchmarks/tests/studio.spec.ts --bail` rejects duplicate pairs and divergent sample, raw attempt and independent oracle receipts, and verifies a consistent artifact.
- `bun tools/scripts/benchmark-artifacts/verify.script.ts --profile=smoke --artifact=<retained-artifact>` verifies previously valid hosted and local visual evidence without regenerating either.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T14:19:45.616Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-39347fab-all-G2/work"}
