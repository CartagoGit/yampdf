---
id: x-c6a8660b
title: "Avoid charging unchanged promotion merge trees twice in CI"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.21
createdAt: 2026-12-13T15:38:38.531Z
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
- **Status**: review
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: For the exact candidate only, treat a two-parent merge node with first parent ancestral to its second parent and with the exact tree of that second parent as introducing no new paths. Continue walking all real ancestor commits. Preserve the existing first-parent changed paths in every other case, including incomplete Git evidence. Keep existing retained evidence validation and exact gate and ci certification unchanged.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves exact promotion tree equivalence avoids redundant paths, an uncertified side still triggers the relevant surface, diverged parents and edited merge trees keep their paths, and an exact candidate still requires coverage."
  - "`bun run typecheck` and `bun run validate` exit 0."
- shipped-in: `221375b21ddd`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts --bail` proves exact promotion tree equivalence avoids redundant paths, an uncertified side still triggers the relevant surface, diverged parents and edited merge trees keep their paths, and an exact candidate still requires coverage.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":171094,"agent":"gpt-6-luna","at":"2026-12-13T15:38:51.341Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-c6a8660b-all/certify-unchanged-synthetic-promotion-trees","wallMs":1858094}
