---
id: x-dfc5ad88
title: "Make protected Chromium cleanup observation resilient to process exit"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T18:21:00.811Z
---

# x-dfc5ad88 — Make protected Chromium cleanup observation resilient to process exit

## goal

Certify Preview cleanup without treating a transient Linux permission race as a process leak or allowing an unresolved process to pass.

## why

GitHub run 52147986696 job 161257040073 failed only in Preview teardown after a same-user sandboxed engine candidate denied /proc environment access.

## non-goals

- No sandbox or permission changes.
- No unqualified success for an unreadable process.
- No registry writes or production deployment.

## slices

- global_gate: none

### S1 — Retry unresolved sandboxed browser ownership within the exit deadline
- **Status**: review
- **Files**: `libs/native/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.test.ts`
- **Gate**: type
- **Decisions**: Keep the fail-closed scoped process-exit check. Retry only Linux permission uncertainty for an engine candidate within the existing deadline. Require a conclusive fresh scan before success and retain the last uncertainty in the failure diagnosis.
- acceptance:
  - "Run `bun test tools/scripts/rust/engine-process.helper.test.ts` to prove an unreadable live engine cannot yield successful cleanup, an unreadable engine that exits during the bounded observation permits a conclusive fresh scan, and the ancestor and unrelated engine behavior is preserved."
  - "Run `bun run validate` and the hosted Preview suite for the final candidate."
- shipped-in: `0a27a51997b5`
- ledger: {"activeMs":52069,"agent":"gpt-6.2-sol","at":"2026-12-27T18:24:44.069Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-dfc5ad88-S1/bounded-unreadable-chromium-observation","wallMs":52069}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/rust/engine-process.helper.test.ts` to prove an unreadable live engine cannot yield successful cleanup, an unreadable engine that exits during the bounded observation permits a conclusive fresh scan, and the ancestor and unrelated engine behavior is preserved.
- Run `bun run validate` and the hosted Preview suite for the final candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T18:21:07.268Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-dfc5ad88-all/work"}
