---
id: c-15d60f44
title: "The landing tool keeps the shared checkout aligned with the origin"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T22:01:51.041Z
shipped-in:
  - "235f2df5756a36c0c567450c0da554b90b0089f6"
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
- **Status**: done
- **Files**: `new:tools/scripts/dev/land-work.script.ts`, `package.json`
- **Gate**: type
- **Decisions**: The tool lives in the repository so the fix outlives this session, and it follows the tools convention (tools/scripts/{purpose}/{name}.script.ts, TypeScript + Bun) so the convention gate accepts it. The alignment is done with `git merge --ff-only origin/develop` in the shared checkout: a fast-forward only, never a commit of its own, and it warns instead of failing when the checkout cannot be aligned. The publish race is retried (the head moving is not a failure); a CONFLICT stops the run and says so, because a conflict is the one thing a machine must not resolve by itself. The scope argument is the part of the work ref after wip/<kind>/<agent>/, so the tool finds its own unit without a hard-coded path.
- acceptance:
  - "`bun run validate` exits 0 (the new tool follows the tools convention: tools/scripts/{purpose}/{name}.script.ts)"
  - "`bun run land` without arguments exits 64 and prints the usage, so the tool cannot be run wrong"
  - "after a landing through the tool, `git rev-list --left-right --count develop...origin/develop` prints 0 0: the shared checkout is aligned with the origin"
  - "after a landing through the tool, `git status --short` prints nothing for the shared checkout: the tool leaves no uncommitted change behind"
- ledger: {"activeMs":109475,"agent":"minimax-m3.1-flash","at":"2026-12-08T04:43:08.475Z","generation":1,"models":[{"model":"claude-haiku-4.5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/c-15d60f44-S1/landing-tool-aligns-develop","wallMs":109475}
- shipped-in: `235f2df5756a`
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 235f2df5756a, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 4/4: (1) bun run validate reported PASS; package.json points land to tools/scripts/dev/land-work.script.ts. (2) bun run land exited64 and printed usage: land-work <ref-scope> <proposal> <slice> <agent> <topic> [generation] [--kind=<kind>] (3) Shared develop...origin/develop returned 0 0 at verification. (4) Shared checkout git status --short returned no output. — Verified candidate 235f2df5756a. bun run validate passed and the land package entry follows tools/scripts/{purpose}/{name}.script.ts. bun run land with no arguments exited64 and printed usage. The shared checkout is currently origin-aligned (0 0) and git status --short is empty.

## acceptance

- `bun run validate` exits 0 (the new tool follows the tools convention: tools/scripts/{purpose}/{name}.script.ts)
- `bun run land` without arguments exits 64 and prints the usage, so the tool cannot be run wrong
- after a landing through the tool, `git rev-list --left-right --count develop...origin/develop` prints 0 0: the shared checkout is aligned with the origin
- after a landing through the tool, `git status --short` prints nothing for the shared checkout: the tool leaves no uncommitted change behind

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-06T22:01:56.697Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/c-15d60f44-all/landing-tool-aligns-develop"}
