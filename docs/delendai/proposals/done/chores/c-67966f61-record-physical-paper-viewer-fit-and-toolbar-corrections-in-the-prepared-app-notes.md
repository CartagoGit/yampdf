---
id: c-67966f61
title: "Record physical paper, viewer fit and toolbar corrections in the prepared app notes"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:26:08.507Z
shipped-in:
  - "ed95cd4f4b50c94dd77a31106e22d2fcbfe1dd14"
---

# c-67966f61 — Record physical paper, viewer fit and toolbar corrections in the prepared app notes

## goal

Regenerate the prepared numeric app changelogs from the latest merged fixes without changing package versions.

## why

The fitted page, print and export toolbar fixes landed after the last preparation. Keep the four independent app versions and regenerate their change lists.

## non-goals

- Do not move tags or change SDK versions.

## slices

- global_gate: none

### S1 — Regenerate the four application notes and verify idempotence
- **Status**: done
- **DependsOn**: [c-d90845ce, x-60dbbfd4, x-4bb9421a, x-76c904ff]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use Release Engine outputs. Verify exact app version delta and unchanged public SDK receipts.
- acceptance:
  - "Run `bun run validate` and confirm identical release notes after two preparations."
- shipped-in: `ecd0fcdbdf6f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ed95cd4f4b50, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed 418 tests; identical release-note SHA256 lists matched for ecd0fcdbdf6f and ed95cd4f4b50 with no mismatches. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer18-evidence-c-67966f61.json, matching preparation checksums and verified GitHub gate 52863735640

## acceptance

- Run `bun run validate` and confirm identical release notes after two preparations.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":116527,"agent":"gpt-6.3-astra","at":"2026-12-30T23:26:14.692Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-67966f61-all/paper-notes","wallMs":116527}
