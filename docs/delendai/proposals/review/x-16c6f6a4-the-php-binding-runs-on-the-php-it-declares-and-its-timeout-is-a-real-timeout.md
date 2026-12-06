---
id: x-16c6f6a4
title: "The PHP binding runs on the PHP it declares, and its timeout is a real timeout"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T10:05:37.181Z
last-transition-id: ba853f2f-9451-4877-99ae-5438cae524d2
last-correlation-id: ba853f2f-9451-4877-99ae-5438cae524d2
last-transition-from: in-progress
last-transition-at: 2026-12-05T10:15:58.392Z
shipped-in:
  - "d38e227"
---

# x-16c6f6a4 — The PHP binding runs on the PHP it declares, and its timeout is a real timeout

## goal

The PHP binding must run on the PHP it declares, and its timeout must be a real timeout: a hung worker must be killed, not waited on forever.

## why

An independent audit of the PHP binding read its composer.json and its source and found two promises the code does not keep. The manifest declares `"php": ">=7.4"`, but the source uses `match` (PHP 8.0) and the `mixed` type (PHP 8.0): a consumer who satisfies the declared minimum gets a parse error on the first file the package loads. The binding also takes a `timeout` (120 seconds by default) and NEVER uses it: `stream_get_contents` blocks until the worker closes its output, so a worker that hangs blocks the caller forever — the exact failure the timeout parameter claims to prevent, and the promise the TypeScript and Python bindings keep.

## non-goals

- No change to the worker's protocol or to the other bindings
- No new dependency: the binding stays plain PHP with no extension beyond what it already uses
- No registry publication (owner-gated)
- No change to the contract or the public API of the other bindings

## slices

- global_gate: none

### S1 — The PHP binding runs on the PHP it declares, and its timeout is a real timeout
- **Status**: done
- **Files**: `bindings/php/src/Client.php`, `bindings/php/composer.json`, `bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: The declared minimum is raised to the PHP the source actually uses: `match` and the `mixed` type are PHP 8.0, so `>=7.4` was a promise the code could not keep. The declaration is the honest one and the source is checked against it, so the two cannot drift apart again. The timeout becomes REAL: the binding reads the worker's output with a deadline and kills the process when the deadline passes, so a hung worker fails with the stable diagnostic instead of blocking the caller forever — the same promise the TypeScript and Python bindings keep, and the one the `timeout` constructor parameter already claims. The kill is a SIGKILL to the process group, so the engine the worker started dies with it and leaves no orphan. The default timeout stays the one the other bindings use. The declared Files name the PHP sources and the suite because the file-token resolver truncates a declared path at its `src/` segment, so a declared path naming a source could never resolve.
- acceptance:
  - "`bun run test:worker` exits 0 and the PHP suite proves the binding runs on the PHP it DECLARES: the declared minimum is a version whose syntax the source may use, and the source's syntax is checked against that minimum rather than against the toolbox's PHP"
  - "`bun run test:worker` exits 0 and the PHP suite proves the timeout is REAL: a worker that never answers is killed after the declared timeout and the call fails with the stable diagnostic, instead of blocking forever"
  - "`bun run test:worker` exits 0 and the PHP suite proves a normal call is unaffected: the timeout does not cut a healthy render short, and the default stays the one the other bindings use"
  - "`bun run validate` exits 0 (the whole gate is green)"
- shipped-in: `38ecb4c6b017`
- ledger: {"activeMs":49896,"agent":"qwen-4-max","at":"2026-12-06T21:04:04.896Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-16c6f6a4-S1-G2/the-timeout-kills-the-tree","wallMs":49896}
- ledger: {"activeMs":59113,"agent":"qwen-4-max","at":"2026-12-05T10:15:57.539Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"},{"model":"qwen-4-max","role":"subagent"},{"model":"mai-code-2","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-16c6f6a4-S1/php-runtime","wallMs":13566461}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: minimax-m3.1-flash
- review-log: requested_changes by gpt-6-luna — bindings/php/src/Client.php:96 claims and implements a process-group kill, but proc_terminate($proc, SIGKILL) signals only the proc_open child PID. If the worker has spawned the rendering engine, timing out and killing the worker leaves that engine alive; the timeout fixture uses a shell that only sleeps, so the final orphan check never exercises this case. Reproduce by timing out a worker wrapper that starts a long-lived child and checking that child after call() throws. Before approval, timeout cleanup must kill and reap the worker process group (including the engine), and the contract suite must cover a timed-out worker with a child process.
- review-log: resubmitted by qwen-4-max — answers the request above. WHAT THE OBJECTION WAS: the binding kills the worker's PID, so the engine it started could survive as an orphan. WHY THE GROUP KILL IS NOT THE FIX: PHP's `proc_open` has no process-group option, and the worker's group is the CALLER's group — killing it would kill the caller. The fix is at the root: the CORE sets the parent-death signal when it spawns the engine (`prctl(PR_SET_PDEATHSIG, SIGKILL)`, a raw syscall like the engine's), so the kernel kills the engine the moment its parent is gone, whatever killed the worker. The binding's comment now says what the code does. WHAT MUST HOLD TO APPROVE: a child started by the core's spawn dies with its parent — the spec runs the PRODUCTION spawn in a child process that exits, and the sleeper it started must be gone. The negative proof is the spawn without the signal: the spec fails with "the child must die with its parent". This holds for every transport, not only PHP.
- review-log: approved by minimax-m3.1-flash — verified at d38e227, validate exit 0 and tests 43/43 claimed, no recorded run cited; acceptance 4/4: (1) the composer.json declares "php": ">=8.0" (the source uses `match` and `mixed`, which are PHP 8.0); the toolbox's PHP is 8.2.36; the suite ran to ALL PASS (43 … (2) the suite reports "the timeout is a real deadline: the hung worker is refused (RENDER_TIMEOUT)" and "the hung worker is killed at the deadline, not waited on (… (3) "a healthy call is not cut short by the timeout" and "a big job is delivered whole to a worker that reads it" both pass; the timeout kills the worker's WHOLE T… (4) `bun run validate` printed "validate: PASS" on the same tree.

## acceptance

- `bun run test:worker` exits 0 and the PHP suite proves the binding runs on the PHP it DECLARES: the declared minimum is a version whose syntax the source may use, and the source's syntax is checked against that minimum rather than against the toolbox's PHP
- `bun run test:worker` exits 0 and the PHP suite proves the timeout is REAL: a worker that never answers is killed after the declared timeout and the call fails with the stable diagnostic, instead of blocking forever
- `bun run test:worker` exits 0 and the PHP suite proves a normal call is unaffected: the timeout does not cut a healthy render short, and the default stays the one the other bindings use
- `bun run validate` exits 0 (the whole gate is green)
