---
id: x-3f15ca56
title: "Reap owned worker descendants on synchronous Linux SDK timeouts"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T12:19:29.308Z
shipped-in:
  - "c9033fd4ee1a"
---

# x-3f15ca56 — Reap owned worker descendants on synchronous Linux SDK timeouts

## goal

Give synchronous Node and Python operations bounded timeout cleanup for ordinary Linux worker descendants while preserving typed failures and legacy worker compatibility.

## why

Public Python render and synchronous TypeScript still supervise the direct process in 618c3acef639655de853697fc9386ae02826abed. The earlier Linux audit at 694a48a02895f03846b1813cf7a94cf57b66402a recorded live owned ordinary descendants after both bindings returned RENDER_TIMEOUT at a 1500 ms deadline. A separate Linux prototype compiled the exact ProcessGuard from 618c3ace and exercised public Node 24.16 render and split plus Python render through a one-shot synthetic owner. All three returned RENDER_TIMEOUT with operation worker in 1588–1653 ms. The recorded worker and child PIDs disappeared and an unrelated control survived each call. The test harness collected only its own adopted child. Its raw receipt is .cache/yampdf/checkpoints/h03-linux-618c3ace.A6GJ4t/owned-process-receipt.jsonl, SHA-256 d8f9858d1eb5fffa1f418a0ffe5fc5c1287623734969e77e705b67e179129987. The prototype only covered ordinary Linux synthetic workers. Python received the timeout frame with a NoneType cause, so the production adapter must preserve the tested subprocess.TimeoutExpired cause with the originating supervisor diagnostic.

## non-goals

- Terminate unrelated processes
- Make a PDF-only operation launch a renderer
- Change the current document network/sandbox policy
- Qualify asynchronous cancellation, Bun worker ownership, macOS, or Windows
- Claim detached-session or managed-renderer ownership, or Python cleanup after successful completion

## slices

- global_gate: none

### S1 — Supervise ordinary Linux descendants in synchronous Node and Python calls
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/ts/test/errors.spec.ts`, `product/yampdf/bindings/python/tests/test_errors.py`, `product/yampdf/core/src/bin/yampdf_worker/main.rs`, `product/yampdf/core/src/io/process_guard.rs`, `product/yampdf/core/src/io/mod.rs`, `new:product/yampdf/core/src/io/worker_supervisor_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `.github/workflows/pr.yml`
- **Gate**: type
- **Decisions**: Reuse the one-shot native ProcessGuard for the Linux ordinary group. Keep worker resolution and explicit YAMPDF_WORKER compatibility, and preserve the worker protocol and transport limits. One monotonic execution deadline covers input and output, with a finite cleanup allowance. The owner establishes group identity at launch and signals it before reaping the leader. Preserve code and operation, including Python chaining subprocess.TimeoutExpired for a timeout the supervisor actually observed. Preserve startup and worker failure diagnostics. Keep the fixture's independent control alive while proving that only recorded owned PIDs exited. A separate proposal must qualify detached sessions. A monotonic caller deadline covers plain Node discovery, guarded worker execution, and any direct legacy fallback. The discovery probe is killed at its deadline and a timeout does not cache a negative capability. The native owner receives a bounded cleanup opportunity after the execution watchdog sends SIGTERM. Bun and non-Linux behavior remains direct. Linux Python owns timeout cleanup and preserves the original subprocess.TimeoutExpired. Ownership on Python success and explicitly detached descendants stays outside S1.
- acceptance:
  - "`bun run validate` and `bun run typecheck` exit 0."
  - "`bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` launches a plain Node subprocess on Linux and proves synchronous render and split preserve RENDER_TIMEOUT and worker, terminate their recorded ordinary worker descendants and leave an independent control alive. Startup and nonzero exit retain their existing contract codes. A TERM-ignoring probe cannot extend a short deadline or start the job. A slow completed legacy probe leaves only the remaining budget for the direct worker."
  - "`python3 product/yampdf/bindings/python/tests/test_errors.py` proves Linux public render terminates the owned ordinary child and preserves RENDER_TIMEOUT, worker, and subprocess.TimeoutExpired as the cause. The independent control remains alive and startup and nonzero exit retain their existing codes. `bun tools/scripts/bindings/test-bindings.script.ts python` separately passes the broader contract suite. The PR bindings job runs the direct Python error and timeout suite as a named step."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test worker_contract_spec -- --test-threads=1` verifies an owned worker and ordinary child actually started, the group is terminated within the cleanup bound, the direct worker is reaped, and an unrelated PID survives. The direct leader must be gone even if an orphan descendant is still waiting for its system reaper."
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/errors.spec.ts @4bca319
- ledger: {"activeMs":90971,"agent":"gpt-6.2-sol","at":"2026-12-13T12:22:56.971Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f15ca56-S1/reap-owned-worker-descendants-on-synchronous","wallMs":90971}
- shipped-in: `c9033fd4ee1a`
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/errors.spec.ts @4bca319
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/errors.spec.ts @4bca319
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/errors.spec.ts @4bca319
- review-log: approved by mai-code-2-flash — verified at c9033fd4ee1a, validate exit 0 and tests 61/61 claimed, no recorded run cited; acceptance 4/4: (1) validate PASS and bun run typecheck exited 0 (2) 6/6 passed including plain Node synchronous render and split reap only owned Linux workers (2.5s) after building the required yampdf-worker binary (3) test_errors.py 8/8 OK; bindings script python 30 tests OK and bindings ALL PASS; pr.yml contains the named step Python binding error and timeout ownership suit… (4) 17 passed/1 ignored including sync_worker_supervisor_times_out_its_owned_group — S1 independently reviewed in G24: validate/typecheck pass, TS errors 6/6, Python errors 8/8 plus bindings ALL PASS with the named pr.yml step, worker contract 17/17. Note: the plain-Node test skips until product/yampdf/core/target/release/yampdf-worker exists; it was built with cargo build --release --locked --bin yampdf-worker before the passing run.

## acceptance

- `bun run validate` and `bun run typecheck` exit 0.
- `bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` launches a plain Node subprocess on Linux and proves synchronous render and split preserve RENDER_TIMEOUT and worker, terminate their recorded ordinary worker descendants and leave an independent control alive. Startup and nonzero exit retain their existing contract codes. A TERM-ignoring probe cannot extend a short deadline or start the job. A slow completed legacy probe leaves only the remaining budget for the direct worker.
- `python3 product/yampdf/bindings/python/tests/test_errors.py` proves Linux public render terminates the owned ordinary child and preserves RENDER_TIMEOUT, worker, and subprocess.TimeoutExpired as the cause. The independent control remains alive and startup and nonzero exit retain their existing codes. `bun tools/scripts/bindings/test-bindings.script.ts python` separately passes the broader contract suite. The PR bindings job runs the direct Python error and timeout suite as a named step.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test worker_contract_spec -- --test-threads=1` verifies an owned worker and ordinary child actually started, the group is terminated within the cleanup bound, the direct worker is reaped, and an unrelated PID survives. The direct leader must be gone even if an orphan descendant is still waiting for its system reaper.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T12:19:36.004Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3f15ca56-all/work"}
