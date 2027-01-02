---
id: c-67966f61
title: "Record physical paper, viewer fit and toolbar corrections in the prepared app notes"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:26:08.507Z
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
- **Status**: review
- **DependsOn**: [c-d90845ce, x-60dbbfd4, x-4bb9421a, x-76c904ff]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use Release Engine outputs. Verify exact app version delta and unchanged public SDK receipts.
- acceptance:
  - "Run `bun run validate` and confirm identical release notes after two preparations."
- shipped-in: `ecd0fcdbdf6f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and confirm identical release notes after two preparations.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":116527,"agent":"gpt-6.3-astra","at":"2026-12-30T23:26:14.692Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-67966f61-all/paper-notes","wallMs":116527}
