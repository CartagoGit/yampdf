---
id: c-9139fb74
title: "Record the YamPdf 0.55.1 Git release and follow main into develop"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T21:48:02.084Z
shipped-in:
  - "fee4eccba62c"
---

# c-9139fb74 — Record the YamPdf 0.55.1 Git release and follow main into develop

## goal

Record the exact Git release delivered by promotion 102 and rehydrate develop from its certified main commit.

## why

The release ledger drives component versions, public views and alpha entry. The Ruby and Downloads Git releases have independent versions, and Git publication must be represented separately from registry publication.

## non-goals

- Recording an unverified RubyGems publication, changing lifecycle stage, or deploying Pages.

## slices

- global_gate: none

### S1 — Record the certified tag and rehydrate develop
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.55.1.md`
- **Gate**: type
- **Decisions**: Use the Release Engine and exact annotated project and component tags. Preserve the published versions and receipt ledger.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.55.1 --revision=EXACT_MAIN` twice, compare the ledger bytes, and verify recorded Ruby and Downloads Git releases with the previous public receipts preserved."
  - "Run `bun run validate` and `gh release view v0.55.1`."
- shipped-in: `fee4eccba62c`
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T21:52:55.924Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-9139fb74-S1/record-the-yampdf-0-55-1-git-release-and-follow"}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at fee4eccba62c, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Retained record-first and record-second logs agree on component mapping; record-first-ledger.json SHA 463e10be equals delivered fee4eccba62c:releases/state.jso… (2) bun run validate passed in complete review tree; gh release view v0.55.1 succeeds and annotated v0.55.1 plus ruby/v0.1.4 peel to 34f5f8f7; typecheck and baseli… — Exact historical ledger snapshot and repeated recorder logs verified; no publication.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.55.1 --revision=EXACT_MAIN` twice, compare the ledger bytes, and verify recorded Ruby and Downloads Git releases with the previous public receipts preserved.
- Run `bun run validate` and `gh release view v0.55.1`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T21:48:10.892Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-9139fb74-all/record-0551-release"}
