---
id: x-4fb69a62
title: "The timeout covers the whole call — a job the worker never reads is refused at the deadline"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T22:10:59.237Z
last-transition-id: 3a47beae-7f09-4902-9094-a5b1d0bd3a87
last-correlation-id: 3a47beae-7f09-4902-9094-a5b1d0bd3a87
last-transition-from: ready
last-transition-at: 2026-12-05T22:19:26.538Z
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
- **Status**: pending
- **Files**: `bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: The deadline is armed BEFORE the job is written, and the write itself is bounded: the stdin pipe is non-blocking and the write waits for the pipe to drain with a select that honours the deadline. A worker that never reads its stdin is killed at the deadline, exactly like a worker that never answers. The job is written in chunks, so a big job does not cost one copy of the whole string per chunk. SOURCE FILE: `bindings/php/src/Client.php` (the call method). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `bindings/php/src/Client.php` is read as `src/Client.php` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is in `bindings/php/tests/contract.php`, the file the suite already uses.
- acceptance:
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the deadline covers the WRITE: a job bigger than the pipe buffer, handed to a worker that never reads it, is refused with RENDER_TIMEOUT instead of blocking the caller"
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the refusal comes at the deadline: the call is refused in less than five seconds with a one-second deadline, and not waited on"
  - "`docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves a healthy call is unaffected: a render is not cut short and the big job is delivered whole"

## acceptance

- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the deadline covers the WRITE: a job bigger than the pipe buffer, handed to a worker that never reads it, is refused with RENDER_TIMEOUT instead of blocking the caller
- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves the refusal comes at the deadline: the call is refused in less than five seconds with a one-second deadline, and not waited on
- `docker run --rm -v <repo>:/work -w /work -e YAMPDF_WORKER=/work/core/target/release/yampdf-worker yampdf-toolbox php bindings/php/tests/contract.php` exits 0 and the suite proves a healthy call is unaffected: a render is not cut short and the big job is delivered whole
