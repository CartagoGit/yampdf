---
id: c-4b7e9c20
title: "Remove redundant proposal intake scratch file"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T10:27:13.549Z
---

# c-4b7e9c20 — Remove redundant proposal intake scratch file

## goal

Remove the tracked root proposal-input.json intake artifact after its content is preserved in immutable Git history and canonical proposal markdown.

## why

proposal-input.json was generated intake data with no repository consumer; the canonical x-7c4f9a21 proposal and landed implementation remain the source of truth.

## non-goals

- Change any proposal markdown
- Change product code
- Rewrite Git history

## slices

- global_gate: none

### S1 — Remove intake artifact
- **Status**: pending
- **Files**: `removed:proposal-input.json`, `removed:cleanup-input.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`test ! -e proposal-input.json` proves the redundant intake file is absent"
  - "`test -f docs/delendai/proposals/done/fixes/x-7c4f9a21-prebuild-the-native-worker-for-clean-capability-e2e-entry.md` proves the canonical proposal remains"
  - "`bun run validate` passes"
- ledger: {"activeMs":227885,"agent":"gpt-5.6-luna","at":"2026-12-14T10:35:42.885Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/c-4b7e9c20-S1/remove-redundant-proposal-intake-scratch-file","wallMs":227885}

## acceptance

- `test ! -e proposal-input.json` proves the redundant intake file is absent
- `test ! -e cleanup-input.json` proves the temporary proposal request file is absent
- `test -f docs/delendai/proposals/done/fixes/x-7c4f9a21-prebuild-the-native-worker-for-clean-capability-e2e-entry.md` proves the canonical proposal remains
- `test -f docs/delendai/proposals/done/fixes/x-58cdde55-the-core-reads-what-it-is-given-and-leaves-nothing-behind.md` proves the prior canonical proposal remains
- `test -f docs/delendai/proposals/review/x-7c4f9a21-prebuild-the-native-worker-for-clean-capability-e2e-entry.md` proves the shipped x-7c4f9a21 record remains
- `test -f docs/delendai/proposals/in-progress/c-4b7e9c20-remove-redundant-proposal-intake-scratch-file.md` proves this cleanup record remains
- `bun run validate` passes

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T10:27:19.312Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/c-4b7e9c20-all/remove-proposal-intake-debris"}
