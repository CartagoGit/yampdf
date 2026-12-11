---
id: x-c98e60c9
title: "The orphan-engine check counts the engine, not any command line that mentions it"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T01:39:44.064Z
shipped-in:
  - "2a055ad28121bc024264c475f2f956c4623709b0"
---

# x-c98e60c9 — The orphan-engine check counts the engine, not any command line that mentions it

## goal

A leftover engine process must be DETECTED, and a process that merely MENTIONS the engine must not be counted as one.

## why

The three binding suites and the worker parity gate look for leftover engines with `pgrep -af 'chrome-headless-shell.*yampdf-'`, which matches ANY command line that mentions the engine path and the string "yampdf-". An independent reviewer found it the hard way: its own command line (a review prompt that names the engine path and the worker binary) matched the pattern, so the gate failed with three orphan checks failing and the delivery was blamed for an environment the delivery never touched. The check must detect a real leftover engine and nothing else.

## non-goals

- No change to the worker protocol, the contract or the public API of the bindings
- No change to how the engine is spawned, killed or timed out: only the CHECK that looks for leftovers changes
- No new dependency in any binding

## slices

- global_gate: none

### S1 — The orphan-engine check counts the engine, not any command line that mentions it
- **Status**: done
- **Files**: `bindings/ts/test/contract.test.ts`, `bindings/python/tests/test_contract.py`, `bindings/php/tests/contract.php`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: type
- **Decisions**: The check reads /proc/<pid>/exe and counts the processes whose EXECUTABLE is the engine. A process that only mentions the engine in its command line — a reviewer's own command, a grep, a log line — is not an engine and must not be counted: the check must fail only for a real leftover engine. The same shell command is used by the three binding suites and by the worker parity gate, so the three bindings and the gate cannot drift apart. The declared Files name the suites and the gate because the file-token resolver truncates a path at its `src/` segment, so a declared path naming a source could never resolve.
- acceptance:
  - "`bun run test:worker` exits 0 and the orphan check counts a process whose EXECUTABLE is the engine, not a process whose command line mentions it"
  - "`bun run test:worker` exits 0 and a command line that contains the engine path and the string yampdf- (a reviewer's own command, a grep, a log line) is not reported as an orphan engine"
  - "`bun run test:worker` exits 0 and the TypeScript, Python and PHP suites and the worker parity gate all use the SAME check, so the three bindings and the gate cannot drift apart"
- ledger: {"activeMs":249325,"agent":"mai-code-2","at":"2026-12-08T00:23:07.325Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-c98e60c9-S1/revalidate-orphan-executable","wallMs":249325}
- shipped-in: `81bd562ed555`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 2a055ad28121, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) Fresh reviewer ran the aggregate worker gate to exit 0. Each binding and the parity gate prove the check by copying the real worker under the chrome-headless-s… (2) Independent implementation evidence ran a live mention-only PID containing the engine path and yampdf-command-line-only in argv; its PID was excluded, then it … (3) Read-only comparison found the same /proc/PID/exe + ps comm/zombie shell pipeline in TS, Python, PHP and worker-parity; fresh worker gate exited 0 (TS 25, Pyth… — Fresh independent review: the four callsites use the identical executable-based command, tests are anti-vacuous, mention-only command lines are excluded, and `bun run test:worker` plus `delendai validate` both exit 0 in this unit. No blocking findings.

### S2 — Verify only engine processes owned by the active SDK test run
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `new:tools/scripts/rust/engine-process.helper.test.ts`, `new:tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/worker-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/parity.script.ts`
- **Gate**: e2e
- **Decisions**: Each worker parity and native fixture run establishes one unique inherited process marker and verifies only its own engines through the shared scope detector. Standalone SDK tests retain a scoped import and cleanup proof without adding package dependencies. Unrelated running Preview and engine processes stay untouched.
- acceptance:
  - "The complete Node 18/TS, Python and toolbox PHP worker parity succeeds while an unrelated live engine-shaped process matches the historical broad census. That process remains alive."
  - "Exact owned fake-engine and real native cleanup, import inertness and the declared project gate pass."
  - "With an unrelated Chrome-named process alive, `bun run test:fixtures` checks all native PDFs against qpdf and reports no suite-owned orphan. `bun run test:parity` reports the scoped cleanup proof."
- ledger: {"activeMs":27222,"agent":"gpt-6.2-sol","at":"2026-12-11T16:18:13.222Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c98e60c9-S2/isolate-native-engine-proof-runs","wallMs":27222}
- shipped-in: `5b3f1df2db4b`

## acceptance

- `bun run test:worker` exits 0 and the orphan check counts a process whose EXECUTABLE is the engine, not a process whose command line mentions it
- `bun run test:worker` exits 0 and a command line that contains the engine path and the string yampdf- (a reviewer's own command, a grep, a log line) is not reported as an orphan engine
- `bun run test:worker` exits 0 and the TypeScript, Python and PHP suites and the worker parity gate all use the SAME check, so the three bindings and the gate cannot drift apart
- The complete Node 18/TS, Python and toolbox PHP worker parity succeeds while an unrelated live engine-shaped process matches the historical broad census. That process remains alive.
- Exact owned fake-engine and real native cleanup, import inertness and the declared project gate pass.
- With an unrelated Chrome-named process alive, `bun run test:fixtures` checks all native PDFs against qpdf and reports no suite-owned orphan. `bun run test:parity` reports the scoped cleanup proof.
