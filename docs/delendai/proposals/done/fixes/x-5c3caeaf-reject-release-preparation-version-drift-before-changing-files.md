---
id: x-5c3caeaf
title: "Reject release preparation version drift before changing files"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T15:00:56.022Z
shipped-in:
  - "4c456640060dd77424b3faacfe019c0b77202f3e"
---

# x-5c3caeaf — Reject release preparation version drift before changing files

## goal

Reject an inconsistent project manifest without modifying any release file, with matching dry-run and write-mode diagnostics.

## why

On an isolated checkout of a0bed601, prepare --prerelease=alpha rejected the root project version 0.20.0 while main still had 0.19.0. Before returning its diagnostic, the command changed the Rust manifest and lock, and the TypeScript, Python and PHP manifests. The root manifest check belongs in the shared preflight.

## non-goals

- Change the version plan or accept a stale baseline
- Claim recovery from interrupted filesystem writes or all external command failures

## slices

- global_gate: none

### S1 — Validate project manifest drift before any preparation writes
- **Status**: done
- **Files**: `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: e2e
- **Decisions**: Read, validate and compute root project metadata before applying component manifest updates. Run the same preflight in dry-run and write mode. Preserve the existing version authorities and successful idempotent reruns. An isolated failed-prepare regression compares the exact files before and after the command.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves both modes reject drift with no working-tree delta and successful preparation remains idempotent."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @d4991f1
- ledger: {"activeMs":3256730,"agent":"gpt-6-luna","at":"2026-12-13T18:28:10.730Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-5c3caeaf-all/prepare-version-preflight","wallMs":12427730}
- shipped-in: `3324730fbec0`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @d4991f1
- review-log: approved by gpt-5.6-luna — verified at 4c456640060d, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) Exact command ran in isolated review worktree: 29 tests passed, 0 failed across both files, including both-mode drift regression and idempotent preparation. Re… (2) bun run typecheck exited 0; bun run validate exited 0 with validate: PASS. — Independent review of delivered merge 4c456640060dd77424b3faacfe019c0b77202f3e. Read the implementation and verified the retained 146-pass/911-expect release-engine receipt plus byte-identical before/dry-run/write drift diffs. Ran the exact acceptance gate in the isolated review worktree: 29/29 tests passed across project-changelog and baseline, bun run typecheck exited 0, and bun run validate passed. No scope or regression defect found.
- review-attribution: gpt-6-luna from commit 4c456640060d names refs/heads/wip/create/gpt-6-luna/x-5c3caeaf-all/prepare-version-preflight (4c456640060dd77424b3faacfe019c0b77202f3e), opened by gpt-5.6-luna

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves both modes reject drift with no working-tree delta and successful preparation remains idempotent.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T15:01:02.791Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-5c3caeaf-all/prepare-version-preflight"}
