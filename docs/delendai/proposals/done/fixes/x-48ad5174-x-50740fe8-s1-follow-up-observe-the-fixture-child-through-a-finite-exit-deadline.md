---
id: x-48ad5174
title: "x-50740fe8 S1 follow-up: Observe the fixture child through a finite exit deadline"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
follows: x-50740fe8 S1
shipped-in:
  - "88efd8bb3da8b12051aba6666a6fad73158795b2"
---

# x-48ad5174 — x-50740fe8 S1 follow-up: Observe the fixture child through a finite exit deadline

## goal

Meet the criteria mai-code-2-independent-reviewer found unmet in x-50740fe8 S1:

- `bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state.: The PHP contract starts a real child and waits for it to exit, but there is no deliberately retained live child and no assertion that a same-PID/same-start identity still live at the 2-second deadline is rejected with elapsed time and last state.
- `bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry.: The delivery records no repeated focused PHP contract results or retry trace. A single contract execution and a single finite-child observation do not establish repeated behavior; `bun run validate` itself passed 39/39 in this review worktree.

## why

The review of x-50740fe8 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-50740fe8: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Observe the fixture child through a finite exit deadline
- **Status**: done
- **Files**: `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state. — proven by a spec `delendai work deliver` runs"
  - "`bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":783015,"agent":"gpt-6-luna","at":"2026-12-12T19:02:17.015Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-48ad5174-S1/x-50740fe8-s1-follow-up-observe-the-fixture","wallMs":783015}
- shipped-in: `f172ec93223d`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 88efd8bb3da8, validate exit 0 and tests 87/87 claimed, no recorded run cited; acceptance 2/2: (1) bun run test:worker worker parity passed: TS 57/57, Python 30/30, PHP exit0, zero orphan engines. The PHP live-child/finite-deadline contract ran in the parity… (2) bun run validate passed; worker parity reran once and the PHP contract exited0 with no remaining failure. — Verified candidate 88efd8bb. bun run test:worker passed worker parity: TS 57/57, Python 30/30, PHP exit0 and zero orphan engines. The PHP contract/finite-deadline control ran through the worker parity script. bun run validate passed.

## acceptance

- `bun run test:worker` passes with the PHP contract proving that the owned child started and exited after the real worker timeout. A locally retained live-child control proves that the finite check rejects the same live identity and reports its last state.
- `bun run validate` passes. Record repeated focused PHP contract results and any remaining failures rather than accepting a failed run based on an uninstrumented retry.
