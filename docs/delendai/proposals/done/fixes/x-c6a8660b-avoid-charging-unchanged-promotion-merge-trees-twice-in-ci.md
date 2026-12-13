---
id: x-c6a8660b
title: "Avoid charging unchanged promotion merge trees twice in CI"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.21
createdAt: 2026-12-13T15:38:38.531Z
shipped-in:
  - "8f251d65f5b7"
---

# x-c6a8660b — Avoid charging unchanged promotion merge trees twice in CI

## goal

Calculate CI changes on the exact candidate without repeating functional suites solely because a fast-forward-equivalent promotion uses a synthetic merge commit.

## why

GitHub PR #45 merge 5378dd40 has an exact tree match with its develop parent 63b4cce3, and its main parent 56d6d359 is already an ancestor of that develop commit. The first-parent history currently attributes 96 changed paths to the synthetic node, while the actual merge adds zero paths beyond the already represented develop ancestry. Review-only changes have repeatedly cancelled those redundant long protected runs.

## non-goals

- Change the required gate or exact SHA and attempt validation
- Accept a different tree or a merge of diverged parents as unchanged
- Trust an unverified push, skip checking real ancestor changes, or bypass a protection rule

## slices

- global_gate: none

### S1 — Avoid counting a promotion wrapper as an additional source change
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: For the exact candidate only, treat a two-parent merge node with first parent ancestral to its second parent and with the exact tree of that second parent as introducing no new paths. Continue walking all real ancestor commits. Preserve the existing first-parent changed paths in every other case, including incomplete Git evidence. Keep existing retained evidence validation and exact gate and ci certification unchanged.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves exact promotion tree equivalence avoids redundant paths, an uncertified side still triggers the relevant surface, diverged parents and edited merge trees keep their paths, and an exact candidate still requires coverage."
  - "`bun run typecheck` and `bun run validate` exit 0."
- shipped-in: `221375b21ddd`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8f251d65f5b7, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g26, provisioned; delivery 221375b21ddd and re-delivery 8f251d65f5b7 are both ancest… (2) Both ran exactly as declared in the same worktree: bun run typecheck exit 0 (bun x tsc --noEmit); bun run validate exit 0 with verdict "validate: PASS". — Approved at re-delivery 8f251d65f5b7 (ancestor of HEAD); the delta from the tested delivery 221375b21ddd is proposal markdown only (5 .md files, 78+/12-) — certification.script.ts and certification.spec.ts are byte-identical to the tree the gates ran on. Non-goals hold: no promotion-path semantics changed beyond avoiding the redundant wrapper count, fail-closed evidence behavior preserved.

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts --bail` proves exact promotion tree equivalence avoids redundant paths, an uncertified side still triggers the relevant surface, diverged parents and edited merge trees keep their paths, and an exact candidate still requires coverage.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":171094,"agent":"gpt-6-luna","at":"2026-12-13T15:38:51.341Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-c6a8660b-all/certify-unchanged-synthetic-promotion-trees","wallMs":1858094}
