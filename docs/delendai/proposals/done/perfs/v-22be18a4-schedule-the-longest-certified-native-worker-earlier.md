---
id: v-22be18a4
title: "Schedule the longest certified native worker earlier"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T05:53:05.045Z
shipped-in:
  - "3eb79a69da51"
---

# v-22be18a4 — Schedule the longest certified native worker earlier

## goal

Reduce the waiting portion of the native worker fan-out by listing the measured long lane early without increasing the four-runner limit.

## why

In OIDC publication 52453410168 the macOS Intel worker ran 9m33s with 7m52s in Cargo and finished about five minutes after the last other worker. It started about 87 seconds after matrix certification, after the first Linux jobs. The earlier publication 52322678962 also spent 6m10s in its Intel Cargo step. Order is an input to job creation; hosted runner availability still determines start.

## non-goals

- Changing supported targets, producing new artifacts or registry versions for a scheduling experiment, changing cache trust, raising parallelism or weakening worker verification.

## slices

- global_gate: none

### S1 — Prioritize macOS Intel and the existing Linux x64 engine producer in the emitted build matrix
- **Status**: done
- **Files**: `tools/scripts/package/worker-artifacts.script.ts`, `new:tools/scripts/package/worker-artifacts.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing target matrix as the single source of platform metadata. Emit macOS Intel and Linux x64 glibc ahead of the other lanes, preserving remaining target order and the order used to assemble certified release assets. Keep the eight exact worker recipes and max-parallel unchanged. Use native worker rehearsal to measure wall clock and report runner queue variability.
- acceptance:
  - "Run `bun test tools/scripts/package/worker-artifacts.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Assert exactly the same eight targets, recipes and membership, with priority applied to scheduling only."
  - "Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate and confirm no forced package version. Use `gh run view` with a read-only native worker rehearsal to record eight successful proofs, job queue/start offsets, Cargo times and complete fan-out time against 52453410168 and 52322678962. Record the observed savings or variability without assuming order guarantees."
- shipped-in: `3eb79a69da51`
- ledger: {"activeMs":136166,"agent":"gpt-6.2-sol","at":"2026-12-29T05:58:39.166Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-22be18a4-S1/schedule-the-longest-certified-native-worker","wallMs":136166}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/worker-artifacts.spec.ts @207ca87
- review-log: approved by gpt-6-luna — verified at 3eb79a69da51, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) On exact review unit, worker-artifacts.spec.ts passed 1/1; workflows.script.ts reported CI WORKFLOWS AUDIT PASS; typecheck exited 0; validate exited 0. The emi… (2) The exact-candidate plan returned currentVersion=nextVersion=0.58.0, stage=pre-alpha, and no publishable component. gh run view confirmed rehearsal 52460712664… — Reviewed exact shipped change 3eb79a69da51. Worker matrix spec passed; workflow audit, typecheck, and validate all passed. The diff changes only the matrix-emission order, leaving the shared target metadata and assemble path unchanged. Exact candidate plan keeps v0.58.0 and all components at their current versions. Read-only rehearsal 52460712664 succeeded with eight proof artifacts and no assembled bundle. The recorded Intel queue offset was 6s vs 70s/87s in the two references; Cargo was 377s vs 370s/472s, and full fan-out 435s vs 497s/660s, so this is one successful observation with expected runner variability, not an ordering guarantee.

## acceptance

- Run `bun test tools/scripts/package/worker-artifacts.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Assert exactly the same eight targets, recipes and membership, with priority applied to scheduling only.
- Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate and confirm no forced package version. Use `gh run view` with a read-only native worker rehearsal to record eight successful proofs, job queue/start offsets, Cargo times and complete fan-out time against 52453410168 and 52322678962. Record the observed savings or variability without assuming order guarantees.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T05:53:16.097Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-22be18a4-all/work"}
