---
id: x-df19b46f
title: "Make merge-session PDF observation resilient to vanished cache subtrees"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T16:24:17.833Z
---

# x-df19b46f — Make merge-session PDF observation resilient to vanished cache subtrees

## goal

Keep the merge-session cleanup observer deterministic when an owned cache directory disappears between recursive directory reads.

## why

Hosted Preview retry hit ENOENT in pdfFilesUnder while waitForUploadCleanup observed a directory concurrently removed by normal cleanup; this is an observer race, not a cleanup failure.

## non-goals

- Do not weaken cleanup assertions
- Do not catch permission, malformed-entry, or unrelated filesystem errors
- Do not change runtime timeout budgets or production merge behavior

## slices

- global_gate: none

### S1 — S1
- **Status**: review
- **Files**: `apps/preview/tests/merge-session.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` proves a recursively vanished owned subtree is treated as absent only for `ENOENT`, while other filesystem errors still surface."
  - "`bun run typecheck` and `bun run validate` pass without changing cleanup assertions or runtime budgets."
- ledger: {"activeMs":74598,"agent":"gpt-5.6-luna","at":"2026-12-20T16:29:33.598Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-df19b46f-S1/make-merge-session-pdf-observation-resilient-to","wallMs":74598}
- shipped-in: `0550bae06284`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `bun test apps/preview/tests/merge-session.spec.ts --bail` proves a recursively vanished owned subtree is treated as absent only for `ENOENT`, while other filesystem errors still surface.
- `bun run typecheck` and `bun run validate` pass without changing cleanup assertions or runtime budgets.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T16:24:29.553Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-df19b46f-all/work"}
