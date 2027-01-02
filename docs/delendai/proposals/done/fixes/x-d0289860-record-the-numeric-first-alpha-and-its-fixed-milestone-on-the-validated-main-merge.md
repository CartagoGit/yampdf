---
id: x-d0289860
title: "Record the numeric first alpha and its fixed milestone on the validated main merge"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T20:32:03.309Z
shipped-in:
  - "ee0e289bfdac21bdbc5e868c09bdb228c9a30c62"
---

# x-d0289860 — Record the numeric first alpha and its fixed milestone on the validated main merge

## goal

Preserve release history and independently verifiable links to the first alpha and component versions.

## why

The ledger still points to pre-alpha after the numeric promotion and does not establish the fixed milestone commit.

## non-goals

- No changes to package versions or registry publication.

## slices

- global_gate: none

### S1 — Record the certified numeric alpha and milestone evidence
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.60.0.md`
- **Gate**: type
- **Decisions**: Use the tagged tree as the version source. Check both annotated tags and record the registry status separately.
- acceptance:
  - "Run `bun run validate` and verify the release ledger against the annotated tags and hosted release notes."
- shipped-in: `21cd0d6be1c6`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ee0e289bfdac, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) PASS: bun validate passed, ledger v0.60.0 matched all 11 annotated tags, fixed milestone eb733bafe8ce2a7499b63a9a171ce972d2459166, and hosted release notes. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer22/proof.test.ts and peer22-proof.log, 100 assertions, original receipts plus live anonymous registry and GitHub

## acceptance

- Run `bun run validate` and verify the release ledger against the annotated tags and hosted release notes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":311773,"agent":"gpt-6.3-astra","at":"2026-12-29T20:32:25.227Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-d0289860-all/record-numeric-alpha","wallMs":311773}
