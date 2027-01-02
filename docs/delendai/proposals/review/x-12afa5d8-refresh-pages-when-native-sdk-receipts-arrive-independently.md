---
id: x-12afa5d8
title: "Refresh Pages when native SDK receipts arrive independently"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:46:56.722Z
---

# x-12afa5d8 — Refresh Pages when native SDK receipts arrive independently

## goal

Publish C and C++ availability changes from the distribution ledger even when no other SDK changes.

## why

The Downloads registry reads nativeSdkPublications separately from publicationReceipts. An isolated native archive or a combined public receipt and non-app release would leave the website behind.

## non-goals

- Do not dispatch for unrelated private records or a release metadata change alone.

## slices

- global_gate: none

### S1 — Account for native SDK receipts in the existing Pages planner
- **Status**: review
- **Files**: `tools/scripts/ci/pages-release.script.ts`, `tools/scripts/ci/pages-release.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the protected handoff, handle additions and withdrawals, ignore key ordering, and retain exact release identity checks.
- acceptance:
  - "Run `bun test tools/scripts/ci/pages-release.spec.ts` with isolated, unchanged and combined receipt cases."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`."
- shipped-in: `e437a7b42e3e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/ci/pages-release.spec.ts` with isolated, unchanged and combined receipt cases.
- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":94569,"agent":"gpt-6.3-astra","at":"2026-12-30T02:47:03.364Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-12afa5d8-all/native-pages-handoff","wallMs":94569}
