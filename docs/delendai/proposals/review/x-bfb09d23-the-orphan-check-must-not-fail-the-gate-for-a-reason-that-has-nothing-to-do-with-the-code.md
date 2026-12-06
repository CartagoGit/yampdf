---
id: x-bfb09d23
title: "The orphan check must not fail the gate for a reason that has nothing to do with the code"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.3.0
createdAt: 2026-12-05T16:29:03.897Z
last-transition-id: 4f3c9a87-63da-48a1-8357-d566909255dd
last-correlation-id: 4f3c9a87-63da-48a1-8357-d566909255dd
last-transition-from: in-progress
last-transition-at: 2026-12-05T16:39:44.719Z
shipped-in:
  - "ebd55db0087b"
  - "a826a6bd425b6d675f9c4f1ffd27559977bbf73f"
---

# x-bfb09d23 — The orphan check must not fail the gate for a reason that has nothing to do with the code

## goal

The engine-orphan check must cost the same on a busy machine as on an idle one. Today it forks one process per PID, so its cost grows with the number of running processes and a loaded machine makes the gate fail with a timeout that says nothing about the product.

## why

The worker parity gate failed on a machine under load with three timeouts, and the three tests that failed were the ones that count the orphan engines. The check reads the EXECUTABLE of every process with `for d in /proc/[0-9]*; do readlink "$d/exe"; done`, which forks `readlink` once per PID: with 971 processes that is 971 forks, 1.8 seconds on an idle machine and more than the 5-second test budget on a loaded one. The same measurement with `ls -l /proc/[0-9]*/exe` reads every symlink in ONE process and takes 0.064 seconds — 28 times faster — and it answers the same question, because `ls -l` prints the symlink's TARGET, which is the executable path. A gate that fails because the developer's machine is busy is a gate that teaches the reader to ignore it.

## non-goals

- No registry publication (owner-gated)
- No change to WHAT the check looks for: the executable of a process, never a command line that merely mentions the engine
- No new dependency in the bindings: the check stays a shell one-liner
- No change to the orphan guarantee itself: a real leftover engine is still counted

## slices

- global_gate: none

### S1 — The orphan check reads every executable in ONE process
- **Status**: done
- **Files**: `bindings/ts/test/contract.test.ts`, `bindings/python/tests/test_contract.py`, `bindings/php/tests/contract.php`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: type
- **Decisions**: The check keeps its meaning and drops its cost: `ls -l /proc/[0-9]*/exe` prints the TARGET of every symlink in one process, and the target IS the executable path. The anti-vacuous proof is a real orphan: a process whose executable is a copy of sleep named chrome-headless-shell is counted by the new form exactly as the old one counted it (measured: 1 and 1), and the cost drops from 1.814 s to 0.064 s with 971 processes. A command line that merely MENTIONS the engine is still not an orphan: the check reads the executable, not the arguments. SOURCE FILES: the four files that carry the check (the TypeScript contract test, the Python contract test, the PHP contract test and the worker parity gate). They are declared in Files: none of them carries a `src/`-like segment, so the file-token resolver keeps them whole.
- acceptance:
  - "`bun run test:worker` exits 0 and the orphan check in the TypeScript contract test reads every executable in ONE process (no fork per PID), and it still counts a real leftover engine"
  - "`bun run test:worker` exits 0 and the orphan check in the Python contract test reads every executable in ONE process, and it still counts a real leftover engine"
  - "`bun run test:worker` exits 0 and the orphan check in the PHP contract test reads every executable in ONE process, and it still counts a real leftover engine"
  - "`bun run test:worker` exits 0 and the worker parity gate's own orphan check reads every executable in ONE process, and a real leftover engine still fails the gate"
- shipped-in: `196e85a892e8`
- ledger: {"activeMs":458306,"agent":"qwen-4-max","at":"2026-12-05T23:05:16.946Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"},{"model":"claude-haiku-4.5","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-bfb09d23-S1-G2/orphan-proof","wallMs":1382054}
- shipped-in: `a826a6bd425b`
- ledger: {"activeMs":37000,"agent":"qwen-4-max","at":"2026-12-05T23:05:16.946Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"},{"model":"claude-haiku-4.5","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-bfb09d23-S1-G2/orphan-proof","wallMs":1867054}
- ledger: {"activeMs":600000,"agent":"qwen-4-max","at":"2026-12-05T16:39:43.687Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"},{"model":"gpt-5.6-luna","role":"subagent"},{"model":"claude-haiku-4.5","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-bfb09d23-S1/orphan-cost","wallMs":22391313}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-6-luna — verified at ebd55db0087b, validate exit 0 and tests 86/86 claimed, no recorded run cited; acceptance 4/4: (1) verified in the TypeScript contract helper source and in all four successful worker gate runs; the suite passed 25 tests and its fake leftover was detected (2) verified in the Python contract helper source and in all four successful worker gate runs; the suite passed 19 tests and its fake leftover was detected (3) verified in the PHP contract helper source and in all four successful worker gate runs; a direct contract run passed all 42 checks including leftover detection (4) verified in the parity script source and all four successful worker gate runs; its self-proof detected the copied fake engine and the gate ended with a clean o… — Reviewed all four acceptance items and non-goals; four bun run test:worker executions exited 0 (TS 25, Python 19, PHP 42; 86 total). The real leftover-engine proofs passed and final orphan scans were clean.
- review-log: resubmitted by qwen-4-max — resubmitted; 1 standing approval(s) void (gpt-6-luna) — they were given for a different state of the code
- review-log: approved by gpt-5.6-luna — verified at a826a6bd425b, validate exit 0 and tests 86/86 claimed, no recorded run cited; acceptance 4/4: (1) Ran `bun run test:worker`; exit 0, reporting `TS: 25 pass`; the TypeScript orphan proof found its real leftover engine, and the final orphan scan was empty. (2) Ran `bun run test:worker`; exit 0, reporting `Python: 19 tests OK`; the Python orphan proof found its real leftover engine, and the final orphan scan was empty. (3) Ran `bun run test:worker`; exit 0, reporting PHP all checks; the required toolbox PHP contract run independently passed 42/42 checks, including the real-leftov… (4) Ran `bun run test:worker`; exit 0 with `WORKER PARITY PASS` and `the orphan check finds a real leftover engine`; the required final `/proc`/`ps` scan returned … — Independent run: test:worker exit 0; TS 25, Python 19, PHP 42; native parity passed and final orphan scan was empty.

## acceptance

- `bun run test:worker` exits 0 and the orphan check in the TypeScript contract test reads every executable in ONE process (no fork per PID), and it still counts a real leftover engine
- `bun run test:worker` exits 0 and the orphan check in the Python contract test reads every executable in ONE process, and it still counts a real leftover engine
- `bun run test:worker` exits 0 and the orphan check in the PHP contract test reads every executable in ONE process, and it still counts a real leftover engine
- `bun run test:worker` exits 0 and the worker parity gate's own orphan check reads every executable in ONE process, and a real leftover engine still fails the gate

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T16:29:06.772Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-bfb09d23-all-G2/orphan-cost"}
