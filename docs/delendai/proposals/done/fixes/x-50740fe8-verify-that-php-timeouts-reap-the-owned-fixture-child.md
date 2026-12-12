---
id: x-50740fe8
title: "Verify that PHP timeouts reap the owned fixture child"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T08:00:21.113Z
shipped-in:
  - "1ce780f2f84f"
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
- **Status**: done
- **Files**: `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: Record the fixture PID and Linux process start time while it is alive. Require evidence that the fixture created its child and then observe the same process through a bounded monotonic deadline. Accept an absent, replaced, dead or zombie process. If its identity persists in a live state when the deadline expires, fail with last state and elapsed time. Treat an unreadable live process as an observation failure. Preserve the existing positive timeout and healthy-worker assertions.
- acceptance:
  - "`bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state."
  - "`bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry."
- ledger: {"activeMs":591104,"agent":"gpt-6.2-sol","at":"2026-12-12T08:30:10.104Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-50740fe8-S1/verify-that-php-timeouts-reap-the-owned-fixture","wallMs":591104}
- shipped-in: `1ce780f2f84f`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- follow-up: x-48ad5174
- review-log: requested_changes by mai-code-2-independent-reviewer — The delivery improves identity tracking and the bounded deadline, but acceptance is incomplete: it does not prove rejection of a deliberately retained live child or repeated focused PHP observations.; unmet: `bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state. => The PHP contract starts a real child and waits for it to exit, but there is no deliberately retained live child and no assertion that a same-PID/same-start identity still live at the 2-second deadline is rejected with elapsed time and last state.; unmet: `bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry. => The delivery records no repeated focused PHP contract results or retry trace. A single contract execution and a single finite-child observation do not establish repeated behavior; `bun run validate` itself passed 39/39 in this review worktree.

## acceptance

- `bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state.
- `bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T08:00:28.074Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-50740fe8-all/work"}
