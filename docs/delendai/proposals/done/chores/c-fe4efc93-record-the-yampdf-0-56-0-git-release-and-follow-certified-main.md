---
id: c-fe4efc93
title: "Record the YamPdf 0.56.0 Git release and follow certified main"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:39:58.958Z
shipped-in:
  - "b5d96a6fdc7d"
---

# c-fe4efc93 — Record the YamPdf 0.56.0 Git release and follow certified main

## goal

Rehydrate develop with the exact main promotion and record the independently versioned Git release without asserting registry availability.

## why

Promotion 103 merges the certified 0.56.0 pre-alpha candidate into main at df526d1c6727a533f7cf857d016b438c41f05f39. The checked-in release ledger drives component downloads, Docs links and lifecycle admission, so it must distinguish the annotated Git tags from independently verified registry receipts.

## non-goals

- Recording new public receipts without exact package and ordinary consumer evidence, deploying Pages, or changing the release lifecycle.

## slices

- global_gate: none

### S1 — Record the exact Git release and preserve public receipts
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.56.0.md`
- **Gate**: type
- **Decisions**: Join only the exact certified main in the owned unit. Let the Release Engine record project and all carried annotated component tags. Preserve the existing published versions and receipt ledger.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.56.0 --revision=df526d1c6727a533f7cf857d016b438c41f05f39` twice, compare the ledger bytes and verify all prior publication receipts are unchanged."
  - "Run `gh release view v0.56.0`, `bun run validate` and `git diff --check`. Confirm exact main ancestry and the independent component version mapping."
- shipped-in: `b5d96a6fdc7d`
- ledger: {"activeMs":339128,"agent":"gpt-6.2-sol","at":"2026-12-28T23:44:13.128Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-fe4efc93-S1/record-the-yampdf-0-56-0-git-release-and-follow","wallMs":339128}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at b5d96a6fdc7d, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Retained reconcile-record and reconcile-record-retry logs document both recorder runs; reconcile-recorded-state.json SHA d54bded7 equals b5d96a6fdc7d:releases/… (2) gh release view v0.56.0 succeeds and tag peels to df526d1c; evidence index maps component versions; bun run validate, typecheck, git diff --check pass and base… — Independent historical ledger byte comparison and current complete-tree gate; no publication.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/c-fe4efc93-S1/record-the-yampdf-0-56-0-git-release-and-follow on develop (refs/heads/wip/implement/gpt-6.2-sol/c-fe4efc93-S1/record-the-yampdf-0-56-0-git-release-and-follow) (b5d96a6fdc7d651f114a9abd4269d129c1b14896), opened by gpt-6-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.56.0 --revision=df526d1c6727a533f7cf857d016b438c41f05f39` twice, compare the ledger bytes and verify all prior publication receipts are unchanged.
- Run `gh release view v0.56.0`, `bun run validate` and `git diff --check`. Confirm exact main ancestry and the independent component version mapping.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:40:05.128Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-fe4efc93-all-G5/record-prealpha-0-56-0-git-release"}
