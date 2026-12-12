---
id: x-50740fe8
title: "Verify that PHP timeouts reap the owned fixture child"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T08:00:21.113Z
---

# x-50740fe8 — Verify that PHP timeouts reap the owned fixture child

## goal

Make the PHP contract test distinguish a persistent worker descendant from a process that has been signaled and is still exiting.

## why

The whole-tree timeout assertion samples /proc once after the PHP call returns. At dabe858142be, independent review observed the assertion fail for child 3878 and pass on a same-SHA retry for child 3884. Earlier reviews f-5f1cf4bb and x-8f70915a observed the same intermittent assertion. No state or timing trace exists for the failing observations, so their cause is unconfirmed.

## non-goals

- Keep production timeout, error classification, process-group signaling and the independent browser-orphan check unchanged in this slice.

## slices

- global_gate: none

### S1 — Observe the fixture child through a finite exit deadline
- **Status**: review
- **Files**: `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: Record the fixture PID and Linux process start time while it is alive. Require evidence that the fixture created its child and then observe the same process through a bounded monotonic deadline. Accept an absent, replaced, dead or zombie process. If its identity persists in a live state when the deadline expires, fail with last state and elapsed time. Treat an unreadable live process as an observation failure. Preserve the existing positive timeout and healthy-worker assertions.
- acceptance:
  - "`bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state."
  - "`bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry."
- ledger: {"activeMs":591104,"agent":"gpt-6.2-sol","at":"2026-12-12T08:30:10.104Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-50740fe8-S1/verify-that-php-timeouts-reap-the-owned-fixture","wallMs":591104}
- shipped-in: `1ce780f2f84f`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state.
- `bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T08:00:28.074Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-50740fe8-all/work"}
