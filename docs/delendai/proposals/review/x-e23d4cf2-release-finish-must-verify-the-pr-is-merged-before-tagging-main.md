---
id: x-e23d4cf2
title: "Release finish must verify the PR is merged before tagging main"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T05:07:17.310Z
last-transition-id: 6872d1f7-22f5-42c7-8446-4bb60efdcb60
last-correlation-id: 6872d1f7-22f5-42c7-8446-4bb60efdcb60
last-transition-from: in-progress
last-transition-at: 2026-12-03T05:10:04.128Z
---

# x-e23d4cf2 — Release finish must verify the PR is merged before tagging main

## goal

release.script.ts finish currently tags whatever origin/main holds, even when the release PR is still OPEN (happened cutting v0.2.0: tag landed on the v0.1.1 sha and had to be deleted and re-created). Add a guard: query gh pr view for the develop->main PR of this version; refuse unless state=MERGED, and tag the PR merge commit.

## why

PROJECT-POLICY §2: tag only on main AFTER the validated PR merges. A finish run before the merge silently tags the previous release — a wrong public artifact.

## non-goals

- No change to the open flow
- No auto-merge inside finish (merge stays an explicit validated step)

## slices

- global_gate: none

### S1 — Guard: finish refuses unmerged PR; tags the merge commit
- **Status**: review
- **Files**: `tools/scripts/release/release.script.ts`
- **Gate**: none
- **Decisions**: use gh pr list --base main --head develop --state all --json number,state,mergeCommit,title to find the PR for the version; match title 'release: v<version>'; MERGED required
- acceptance:
  - "`bun x tsc --noEmit` exits 0 and finish refuses with a clear message when the develop->main PR is not MERGED (verified against a closed/dummy query path), tagging only the PR merge commit otherwise"
- shipped-in: `44829503fef9`
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun x tsc --noEmit` exits 0 and finish refuses with a clear message when the develop->main PR is not MERGED (verified against a closed/dummy query path), tagging only the PR merge commit otherwise
