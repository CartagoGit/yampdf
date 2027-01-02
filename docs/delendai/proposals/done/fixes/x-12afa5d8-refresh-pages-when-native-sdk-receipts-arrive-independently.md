---
id: x-12afa5d8
title: "Refresh Pages when native SDK receipts arrive independently"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:46:56.722Z
shipped-in:
  - "9e3abb456feefa2ddb61e70bbc438dadc5cd3fc6"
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
- **Status**: done
- **Files**: `tools/scripts/ci/pages-release.script.ts`, `tools/scripts/ci/pages-release.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the protected handoff, handle additions and withdrawals, ignore key ordering, and retain exact release identity checks.
- acceptance:
  - "Run `bun test tools/scripts/ci/pages-release.spec.ts` with isolated, unchanged and combined receipt cases."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`."
- shipped-in: `e437a7b42e3e`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 9e3abb456fee, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 2/2: (1) Pages release tests passed 19 of 19, covering native SDK additions, withdrawals, unchanged native records, combined receipts and malformed identities. (2) validate passed, and CI workflow audit passed after the 19 focused Pages release and handoff tests completed with 0 failures. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer15-pass.log + peer15-workflows.log plus verified local gates on 9b888aeb9

## acceptance

- Run `bun test tools/scripts/ci/pages-release.spec.ts` with isolated, unchanged and combined receipt cases.
- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":94569,"agent":"gpt-6.3-astra","at":"2026-12-30T02:47:03.364Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-12afa5d8-all/native-pages-handoff","wallMs":94569}
