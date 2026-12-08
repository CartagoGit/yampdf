---
id: c-15d60f44
title: "The landing tool keeps the shared checkout aligned with the origin"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T22:01:51.041Z
last-transition-id: 6161b807-3e96-4ee8-82b4-b20051f26fdd
last-correlation-id: 6161b807-3e96-4ee8-82b4-b20051f26fdd
last-transition-from: in-progress
last-transition-at: 2026-12-08T04:43:08.688Z
---

# c-15d60f44 — The landing tool keeps the shared checkout aligned with the origin

## goal

A landing tool that survives a MOVING integration branch and leaves the shared checkout aligned with the origin, so `develop` is never behind `origin/develop`.

## why

Measured on this repository: `delendai work publish` PUSHES the merge to origin but does NOT move the shared checkout's `develop` ref. The checkout was left 3 commits behind origin/develop with a clean tree, which is why a plain `git pull` looked like it brought uncommitted changes: the user was seeing 30 commits of other agents' work land at once (19 merges in 2h47) on a branch that was never moved locally. Separately, a publish refuses with "not built on <sha>" whenever the head moved between the merge and the publish (the integration branch moves every few minutes), which is a race and must be retried, not reported. The tool lands the unit with the retry and then fast-forwards the shared checkout to origin/develop.

## non-goals

- No change to the delendai server itself: the tool works around the published behaviour, it does not patch it.
- No change to how the other agents work.
- No registry publication (owner-gated).

## slices

- global_gate: none

### S1 — The landing tool lands a unit and aligns the shared checkout
- **Status**: review
- **Files**: `new:tools/scripts/dev/land-work.script.ts`, `package.json`
- **Gate**: type
- **Decisions**: The tool lives in the repository so the fix outlives this session, and it follows the tools convention (tools/scripts/{purpose}/{name}.script.ts, TypeScript + Bun) so the convention gate accepts it. The alignment is done with `git merge --ff-only origin/develop` in the shared checkout: a fast-forward only, never a commit of its own, and it warns instead of failing when the checkout cannot be aligned. The publish race is retried (the head moving is not a failure); a CONFLICT stops the run and says so, because a conflict is the one thing a machine must not resolve by itself. The scope argument is the part of the work ref after wip/<kind>/<agent>/, so the tool finds its own unit without a hard-coded path.
- acceptance:
  - "`bun run validate` exits 0 (the new tool follows the tools convention: tools/scripts/{purpose}/{name}.script.ts)"
  - "`bun run land` without arguments exits 64 and prints the usage, so the tool cannot be run wrong"
  - "after a landing through the tool, `git rev-list --left-right --count develop...origin/develop` prints 0 0: the shared checkout is aligned with the origin"
  - "after a landing through the tool, `git status --short` prints nothing for the shared checkout: the tool leaves no uncommitted change behind"
- review-state: in_review
- review-implementer: minimax-m3.1-flash
- ledger: {"activeMs":109475,"agent":"minimax-m3.1-flash","at":"2026-12-08T04:43:08.475Z","generation":1,"models":[{"model":"claude-haiku-4.5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/c-15d60f44-S1/landing-tool-aligns-develop","wallMs":109475}
- shipped-in: `235f2df5756a`

## acceptance

- `bun run validate` exits 0 (the new tool follows the tools convention: tools/scripts/{purpose}/{name}.script.ts)
- `bun run land` without arguments exits 64 and prints the usage, so the tool cannot be run wrong
- after a landing through the tool, `git rev-list --left-right --count develop...origin/develop` prints 0 0: the shared checkout is aligned with the origin
- after a landing through the tool, `git status --short` prints nothing for the shared checkout: the tool leaves no uncommitted change behind

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-06T22:01:56.697Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/c-15d60f44-all/landing-tool-aligns-develop"}
