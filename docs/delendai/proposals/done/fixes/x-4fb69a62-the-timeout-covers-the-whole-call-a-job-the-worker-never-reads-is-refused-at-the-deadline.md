---
id: x-4fb69a62
title: "The timeout covers the whole call — a job the worker never reads is refused at the deadline"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T22:10:59.237Z
last-transition-id: c21f0a20-f7cf-4b9a-98d0-1fc088b573dd
last-correlation-id: c21f0a20-f7cf-4b9a-98d0-1fc088b573dd
last-transition-from: in-progress
last-transition-at: 2026-12-05T22:19:30.951Z
last-transition-id: b4bdef04-585d-44f9-bbc4-c77756af6559
last-correlation-id: b4bdef04-585d-44f9-bbc4-c77756af6559
last-transition-from: review
last-transition-at: 2026-12-06T05:15:08.167Z
shipped-in:
  - "80ad8ac7b371"
---

# x-4fb69a62 — The timeout covers the whole call — a job the worker never reads is refused at the deadline

## goal

The timeout the PHP binding promises must cover the WHOLE call, not only the answer. Today the job is written to the worker BEFORE the deadline is armed, so a job bigger than the pipe buffer blocks the caller forever and the timeout never applies.

## why

An independent audit read the three bindings and found that the PHP one promises a timeout it does not keep. The client writes the whole job to the worker's stdin BEFORE it arms the deadline, and a write to a pipe blocks until the reader drains it. The pipe holds 64 KB, so a job bigger than that (a batch of a few hundred documents) blocks the caller for as long as the worker takes to read it — and a worker that never reads it blocks the caller FOREVER, because the deadline that would have ended the call does not exist yet. The TypeScript binding bounds the whole call with spawnSync's timeout and the Python one with subprocess.run's, so the PHP binding is the odd one out: the promise the constructor makes is not the promise the other two keep.

## non-goals

- No registry publication (owner-gated)
- No change to the timeout's default value or to the error code: a worker that does not answer in time is still RENDER_TIMEOUT
- No change to the framed protocol or to what a job contains
- No change to the TypeScript or the Python binding: they already bound the whole call

## slices

- global_gate: none

### S1 — The deadline covers the write, not only the answer
- **Status**: done
- **Files**: `bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: The deadline is armed BEFORE the job is written, and the write itself is bounded: the stdin pipe is non-blocking and the write waits for the pipe to drain with a select that honours the deadline. A worker that never reads its stdin is killed at the deadline, exactly like a worker that never answers. The job is written in chunks, so a big job does not cost one copy of the whole string per chunk. SOURCE FILE: `bindings/php/src/Client.php` (the call method). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `bindings/php/src/Client.php` is read as `src/Client.php` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is in `bindings/php/tests/contract.php`, the file the suite already uses.
- acceptance:
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the deadline covers the WRITE: a job bigger than the pipe buffer, handed to a worker that never reads it, is refused with RENDER_TIMEOUT instead of blocking the caller"
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the refusal comes at the deadline: the call is refused in less than five seconds with a one-second deadline, and not waited on"
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves a healthy call is unaffected: a render is not cut short and the big job is delivered whole"
- ledger: {"activeMs":30335,"agent":"qwen-4-max","at":"2026-12-05T22:19:30.335Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-4fb69a62-S1/php-write-deadline","wallMs":30335}
- shipped-in: `80ad8ac7b371`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: requested_changes by gpt-6-luna — Please update the slice shipped-in evidence to the commit that contains the complete nonblocking, deadline-aware chunked write, or include that change in the reviewed delivery. Reproduce the mismatch with git show 710b1ec:bindings/php/src/Client.php: it still performs fwrite($pipes[0], $input) before closing stdin. The current checkout passes only because later checkpoint a43d81a adds the loop, stream_select, and write-time timeout handling. Acceptance must hold at the commit recorded as shipped-in.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: The deadline is armed BEFORE the write and the write itself is bounded: the job is written in chunks over a non-blocking pipe with stream_select, so a worker that never reads its stdin is refused at the deadline. Shipped in a43d81a, the commit that carries the complete chunked, deadline-aware write.
- review-log: approved by gpt-5.6-luna — verified at 80ad8ac7b371, validate exit 0 and tests 42/42 claimed, no recorded run cited; acceptance 3/3: (1) Verified with `git show 80ad8ac7b371:bindings/php/src/Client.php | grep -n 'stream_select\\|fwrite\\|deadline'`; the delivered source shows the deadline before… (2) Ran the required toolbox PHP suite; exit 0 and it reported `the blocked write is refused at the deadline, not waited on (1s)`; elapsed time was 3.65 seconds. (3) Ran the required toolbox PHP suite; exit 0 and it reported `a healthy call is not cut short by the timeout` and `a big job is delivered whole to a worker that … — Independent run: source grep confirmed deadline-aware chunked write; toolbox PHP contract exited 0 with 42/42 checks and ALL PASS in 3.65 seconds.

## acceptance

- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the deadline covers the WRITE: a job bigger than the pipe buffer, handed to a worker that never reads it, is refused with RENDER_TIMEOUT instead of blocking the caller
- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the refusal comes at the deadline: the call is refused in less than five seconds with a one-second deadline, and not waited on
- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves a healthy call is unaffected: a render is not cut short and the big job is delivered whole
