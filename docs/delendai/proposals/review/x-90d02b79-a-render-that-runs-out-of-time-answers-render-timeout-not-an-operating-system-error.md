---
id: x-90d02b79
title: "A render that runs out of time answers RENDER_TIMEOUT, not an operating-system error"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T22:24:06.731Z
last-transition-id: 1912d0f3-0bf8-4096-acbd-b6d48e859ea5
last-correlation-id: 1912d0f3-0bf8-4096-acbd-b6d48e859ea5
last-transition-from: in-progress
last-transition-at: 2026-12-05T22:42:48.587Z
shipped-in:
  - "cdcf5e3b7b6f"
  - "222b69f9bcb4a83f35b52b5daa3e9b8a6a6874ea"
---

# x-90d02b79 — A render that runs out of time answers RENDER_TIMEOUT, not an operating-system error

## goal

A render that runs out of time must answer RENDER_TIMEOUT, the code every caller may rely on. Today it answers IO_ERROR with the text of an operating-system error, because the socket's own read timeout fires first and the failure is read as a broken pipe instead of as an expired deadline.

## why

The PHP suite proved it: a render of a large document failed with [IO_ERROR] render: cdp read: IO error: Resource temporarily unavailable (os error 11). The engine's connection carries a read timeout, and when that timeout expires the socket says it had nothing to read — the operating system calls that EAGAIN, and the core reads it as a broken connection. But it is not a broken connection: it is the deadline arriving. The render service checks its own deadline only BETWEEN the reads, so the read that hits the socket timeout ends the render with the wrong code — the caller is told the transport broke when the truth is that the render took too long. The stable codes are a promise the whole SDK makes, and this is the one moment where the promise is broken: exactly when the render times out, the caller cannot tell a timeout from a crash.

## non-goals

- No registry publication (owner-gated)
- No change to the timeout's VALUE: the same deadline applies, it is only reported honestly
- No change to the other error codes: a missing engine is still ENGINE_UNAVAILABLE and a broken pipe is still IO_ERROR
- No change to the engine's lifecycle or to the renderer

## slices

- global_gate: none

### S1 — The timeout of a render is reported as RENDER_TIMEOUT
- **Status**: done
- **Files**: `new:core/tests/errors_classification_spec.rs`
- **Gate**: type
- **Decisions**: The failure the socket reports when its own read timeout expires is a TIMEOUT, and it is classified as one: the classification reads the message of the failure, and a socket that had nothing to read for as long as it was allowed to wait says exactly that. The rules that decide the code stay in one place, the classifier, so every path that reports an engine failure agrees. SOURCE FILE: `core/src/contract/errors_constant.rs` (the classifier). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/contract/errors_constant.rs` is read as `src/contract/errors_constant.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/errors_classification_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test errors_classification_spec -- --test-threads=1` exits 0 and the spec proves the classification of the failure the socket reports when its read timeout expires is RENDER_TIMEOUT and not IO_ERROR"
  - "`cd core && cargo test --release --test errors_classification_spec -- --test-threads=1` exits 0 and the spec proves the OTHER failures keep their own codes: a missing engine is still ENGINE_UNAVAILABLE and a broken connection is still IO_ERROR"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":20588,"agent":"qwen-4-max","at":"2026-12-05T22:27:46.588Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-90d02b79-S1/classify-timeout","wallMs":20588}
- shipped-in: `cdcf5e3b7b6f`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-6-luna — verified at cdcf5e3b7b6f, validate exit 0 and tests 118/118 claimed, no recorded run cited; acceptance 3/3: (1) verified: both runs exited 0; 4/4 pass, including the socket timeout case expecting RENDER_TIMEOUT (2) verified: both runs exited 0; the spec checks missing engine as ENGINE_UNAVAILABLE and reset/broken pipe as IO_ERROR (3) verified: full core suite exited 0, 118/118 passed — Verified the classifier change and its regression cases; no listed non-goal or out-of-scope regression found.
- review-log: resubmitted by qwen-4-max — resubmitted; 1 standing approval(s) void (gpt-6-luna) — they were given for a different state of the code
- review-log: approved by gpt-5.6-luna — verified at cdcf5e3b7b6f, validate exit 0 and tests 152/152 claimed, no recorded run cited; acceptance 3/3: (1) Ran `cd core && cargo test --release --test errors_classification_spec -- --test-threads=1`; exit 0 with 4 passed, 0 failed, including the socket timeout class… (2) Ran the same errors_classification_spec command; exit 0 with 4 passed, 0 failed, including ENGINE_UNAVAILABLE for missing engine cases and IO_ERROR for reset/b… (3) Ran `cd core && cargo test --release -- --test-threads=1`; exit 0 with 152 passed, 0 failed across the release core suite. — Verified the recorded timeout classification cases and the complete release core suite.

### S2 — The render waits for its deadline instead of reading a timeout as a broken pipe
- **Status**: done
- **Files**: `new:core/tests/render_wait_spec.rs`
- **Gate**: type
- **Decisions**: The read of the engine's answer waits for the socket's own timeout to expire and then waits AGAIN, until the render's deadline decides that the wait is over: a socket that had nothing to say for a moment is not a broken connection. The deadline is checked before every wait, so the wait that follows the deadline is never made. The loop that waits for the answer and the loop that waits for the lifecycle event both wait this way, and both answer RENDER_TIMEOUT when the deadline passes. SOURCE FILE: `core/src/render/render_service.rs` (the two waits for an answer). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/render/render_service.rs` is read as `src/render/render_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/render_wait_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test render_wait_spec -- --test-threads=1` exits 0 and the spec proves the render waits for its own deadline: a socket that has nothing to say is waited for, and the deadline answers with RENDER_TIMEOUT instead of an operating-system error"
  - "`cd core && cargo test --release --test render_wait_spec -- --test-threads=1` exits 0 and the spec proves a render that answers in time is unaffected: the answer is read and returned as it is"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":42310,"agent":"qwen-4-max","at":"2026-12-05T22:42:47.310Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-90d02b79-S2/render-wait","wallMs":42310}
- shipped-in: `222b69f9bcb4`
- review-state: in_review
- review-implementer: qwen-4-max
- review-log: approved by gpt-6-luna — verified at 222b69f9bcb4, validate exit 0 and tests 118/118 claimed, no recorded run cited; acceptance 3/3: (1) verified: both runs exited 0; the real-engine never-answer case returned RENDER_TIMEOUT within 30 seconds (2) verified: both runs exited 0; the real-engine quick render returned a PDF (3) verified: full core suite exited 0, 118/118 passed — Verified both real-engine wait paths and the suite; the timeout value, engine lifecycle, and other error codes remain unchanged.
- review-log: resubmitted by qwen-4-max — resubmitted; 1 standing approval(s) void (gpt-6-luna) — they were given for a different state of the code

## acceptance

- `cd core && cargo test --release --test errors_classification_spec -- --test-threads=1` exits 0 and the spec proves the classification of the failure the socket reports when its read timeout expires is RENDER_TIMEOUT and not IO_ERROR
- `cd core && cargo test --release --test errors_classification_spec -- --test-threads=1` exits 0 and the spec proves the OTHER failures keep their own codes: a missing engine is still ENGINE_UNAVAILABLE and a broken connection is still IO_ERROR
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test render_wait_spec -- --test-threads=1` exits 0 and the spec proves the render waits for its own deadline: a socket that has nothing to say is waited for, and the deadline answers with RENDER_TIMEOUT instead of an operating-system error
- `cd core && cargo test --release --test render_wait_spec -- --test-threads=1` exits 0 and the spec proves a render that answers in time is unaffected: the answer is read and returned as it is
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
