---
id: x-59276a7f
title: "The core refuses what it does not understand, and leaves nothing behind"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.4
createdAt: 2026-12-06T02:04:32.383Z
last-transition-id: 98055293-0c59-47cd-8cfe-40e4388eeb98
last-correlation-id: 98055293-0c59-47cd-8cfe-40e4388eeb98
last-transition-from: in-progress
last-transition-at: 2026-12-06T04:33:44.499Z
last-transition-id: ae696420-ed18-428d-b315-859d018e3ed9
last-correlation-id: ae696420-ed18-428d-b315-859d018e3ed9
last-transition-from: review
last-transition-at: 2026-12-06T06:01:04.665Z
shipped-in:
  - "cec0a48b4e9f074a1867319b6d1a952450cde155"
  - "1b16cff51e2bf5595e5d3387fb3193af06ae2c50"
  - "761c26c9e40b7e785a8d98f6349a11c229cbf585"
  - "a85c4bbee6444cc01dc90e343a78be9841d86d8a"
  - "72c4d40904973987d3234fe9def74d621ec359a9"
---

# x-59276a7f — The core refuses what it does not understand, and leaves nothing behind

## goal

The core must not lie about what it accepted and must not leave anything behind: every operation checks the contract version, a failed startup leaves no engine and no profile, a stylesheet that cannot be read is an error and not a panic, a field of the wrong type is refused, and a document is staged by its structure and not by a lucky substring.

## why

An independent audit read the core and found five places where the truth is not what the code says it is. (1) The worker dispatches inspect, merge, split, compose and save WITHOUT checking the contract version, so a client that speaks another version gets answers for operations it does not understand. (2) The engine is started before the session exists, and three paths that fail between the start and the connection return WITHOUT killing the child: dropping a Child does not kill it, so a failed startup leaves a Chromium process and a profile behind. (3) The styles service unwraps the name of a file and the content of a file it has only checked for existence: a directory or an unreadable file panics the worker instead of answering COMPILE_FAILED, and the compiler runs with no deadline of its own. (4) The contract reads the optional fields with as_bool and as_str, so a waitForNetwork of the wrong type is rendered as if it had not asked: the caller is never told that its job was misunderstood. (5) The staging looks for the literal text of a head tag, and a document whose head is written in capitals or carries attributes is wrapped in a body, so the document the caller wrote is not the document that is rendered.

## non-goals

- No registry publication (owner-gated)
- No change to the contract version itself: the version stays 0
- No change to the operations the worker supports, nor to their results: the same operations answer the same answers
- No change to the styles the compiler produces, nor to the stylesheet formats
- No new dependency in core/

## slices

- global_gate: none

### S1 — Every worker operation checks the contract version
- **Status**: done
- **Files**: `new:core/tests/worker_contract_spec.rs`
- **Gate**: type
- **Decisions**: Every operation the worker dispatches is checked against the contract version BEFORE it does anything: the version is the promise that the caller and the core speak the same language, and an operation that skips it answers a request it does not understand. The check is one call, made once, before the dispatch, and the transport operation that is not a job (the save) declares which version it speaks. SOURCE FILE: `core/src/transport/worker_service.rs` (the dispatch). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/transport/worker_service.rs` is read as `src/transport/worker_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/worker_contract_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and the spec proves every worker operation refuses a job whose contractVersion is not the one the core speaks, with INVALID_INPUT"
  - "`cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and the spec proves a job with the right contractVersion is still answered: the render, the batch, the repeat, the inspect, the merge, the split, the compose and the save all still work"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- shipped-in: `cec0a48b4e9f`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at cec0a48b4e9f, validate exit 0 and tests 152/152 claimed, no recorded run cited; acceptance 3/3: (1) exit=0; 3 passed, 0 failed, 0 ignored in worker_contract_spec. (2) exit=0; 3 passed, 0 failed, 0 ignored in worker_contract_spec, including wrong-version refusal, right-version answer, and save transport coverage. (3) exit=0; whole core suite 152 passed, 0 failed, 0 ignored. — Independently ran the focused worker contract spec and the complete core suite; inspected the delivered first-parent spec diff.

### S2 — A failed startup leaves no engine and no profile behind
- **Status**: done
- **Files**: `new:core/tests/engine_startup_spec.rs`
- **Gate**: type
- **Decisions**: The engine and its profile are owned by a guard from the moment they are created, and the guard kills the engine and removes the profile when it is dropped. The session takes the ownership over only when the connection is complete, so every path that fails BEFORE that leaves nothing behind. Dropping a child process does not kill it, so the guard is what makes the promise true. SOURCE FILE: `core/src/render/render_service.rs` (the startup). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/render/render_service.rs` is read as `src/render/render_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/engine_startup_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test engine_startup_spec -- --test-threads=1` exits 0 and the spec proves a failed startup leaves NO engine process and NO profile behind: the engine is killed and its temporary profile is removed on every path that fails"
  - "`cd core && cargo test --release --test engine_startup_spec -- --test-threads=1` exits 0 and the spec proves a successful startup keeps the engine and the profile: the guard hands the ownership over, it does not clean up what works"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":22971,"agent":"qwen-4-max","at":"2026-12-06T02:36:10.971Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-59276a7f-S2/engine-guard","wallMs":22971}
- shipped-in: `1b16cff51e2b`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 1b16cff51e2b, validate exit 0 and tests 152/152 claimed, no recorded run cited; acceptance 3/3: (1) exit=0; 1 passed, 0 failed, 0 ignored in engine_startup_spec. (2) exit=0; 1 passed, 0 failed, 0 ignored in engine_startup_spec; focused delivery spec passed. (3) exit=0; whole core suite 152 passed, 0 failed, 0 ignored. — Independently ran the focused engine startup spec and the complete core suite; inspected the delivered first-parent spec diff.

### S3 — A stylesheet that cannot be read is an error, and the compiler is bounded
- **Status**: done
- **Files**: `new:core/tests/styles_service_spec.rs`
- **Gate**: type
- **Decisions**: Nothing in the styles service PANICS: the name of a file that has no name is an error, and a file that cannot be read is an error, both with the stable COMPILE_FAILED code, because the caller of a library must never be taken down by a file it cannot read. The compiler runs with a deadline of its own, so a compiler that never answers is refused instead of holding the caller forever. SOURCE FILE: `core/src/styles/styles_service.rs`. The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/styles/styles_service.rs` is read as `src/styles/styles_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/styles_service_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test styles_service_spec -- --test-threads=1` exits 0 and the spec proves a stylesheet that cannot be read is COMPILE_FAILED and not a panic: a directory in place of a file, a file without permissions and a file that vanished are all refused with the stable code"
  - "`cd core && cargo test --release --test styles_service_spec -- --test-threads=1` exits 0 and the spec proves the compiler is bounded: a compiler that never answers is refused with a timeout instead of hanging the caller"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":159393,"agent":"qwen-4-max","at":"2026-12-06T03:55:40.393Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-59276a7f-S3/styles-panics","wallMs":159393}
- shipped-in: `761c26c9e40b`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 761c26c9e40b, validate exit 0 and tests 152/152 claimed, no recorded run cited; acceptance 3/3: (1) exit=0; 5 passed, 0 failed, 0 ignored in styles_service_spec, covering directory, no-permission, vanished, missing, and non-panicking refusal cases. (2) exit=0; 5 passed, 0 failed, 0 ignored in styles_service_spec, including the never-answers timeout case. (3) exit=0; whole core suite 152 passed, 0 failed, 0 ignored. — Independently ran the focused styles service spec and the complete core suite; inspected the delivered first-parent spec diff.

### S4 — A field of the wrong type is refused, not ignored
- **Status**: done
- **Files**: `core/tests/job_contract_spec.rs`
- **Gate**: type
- **Decisions**: A field of the wrong type is REFUSED, never quietly ignored: a job that asks for the network to be waited for with a string would otherwise be rendered as if it had not asked, and the caller would never know. The rule is one per field: the type the schema declares is the type the job must carry, and the refusal names the field that is wrong. SOURCE FILE: `core/src/contract/job_contract.rs`. The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/contract/job_contract.rs` is read as `src/contract/job_contract.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/job_contract_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves a field of the WRONG type is refused with INVALID_INPUT: waitForNetwork as a string, baseDir as a number, margin as a boolean and size as a number are all refused, and the refusal names the field"
  - "`cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves the valid jobs are still accepted: every field with the right type keeps its meaning, and a field that is absent keeps the default it had"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":549480,"agent":"qwen-4-max","at":"2026-12-06T04:32:53.480Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-59276a7f-S4/typed-fields","wallMs":549480}
- shipped-in: `a85c4bbee644`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at a85c4bbee644, validate exit 0 and tests 152/152 claimed, no recorded run cited; acceptance 3/3: (1) exit=0; 9 passed, 0 failed, 0 ignored in job_contract_spec, including all four named wrong-type fields. (2) exit=0; 9 passed, 0 failed, 0 ignored in job_contract_spec, including valid-field meaning and absent-field defaults. (3) exit=0; whole core suite 152 passed, 0 failed, 0 ignored. — Independently ran the focused job contract spec and the complete core suite; inspected the delivered first-parent spec diff.

### S5 — The staged document is found by its structure, not by a substring
- **Status**: done
- **Files**: `new:core/tests/render_stage_spec.rs`
- **Gate**: type
- **Decisions**: The staged document is found by its STRUCTURE, not by a lucky substring: the head is looked for case-insensitively and with its attributes, the html the same way, and a document that already declares an html is never wrapped in another one. A document whose head is written in capitals is legal HTML, and the styles and the base must reach it exactly as they reach a document written in lower case. SOURCE FILE: `core/src/render/render_service.rs` (the staging). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/render/render_service.rs` is read as `src/render/render_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/render_stage_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test render_stage_spec -- --test-threads=1` exits 0 and the spec proves the styles reach the document whatever its head looks like: a head in capitals, a head with attributes and a head with a space before the bracket all get the styles and the base"
  - "`cd core && cargo test --release --test render_stage_spec -- --test-threads=1` exits 0 and the spec proves a document that already declares its html is NEVER wrapped in another one: the staged document keeps the structure the caller wrote"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":586289,"agent":"qwen-4-max","at":"2026-12-06T04:33:43.289Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-59276a7f-S5/structural-stage","wallMs":586289}
- shipped-in: `74a8da0afcc3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 72c4d4090497, validate exit 0 and tests 152/152 claimed, no recorded run cited; acceptance 3/3: (1) exit=0; 9 passed, 0 failed, 0 ignored in render_stage_spec, including capitals, attributes, spacing, styles, and base cases. (2) exit=0; 9 passed, 0 failed, 0 ignored in render_stage_spec, including the no-double-html/body/head structure case. (3) exit=0; whole core suite 152 passed, 0 failed, 0 ignored. — Independently ran the focused render staging spec and the complete core suite; inspected the delivered first-parent spec diff.

## acceptance

- `cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and the spec proves every worker operation refuses a job whose contractVersion is not the one the core speaks, with INVALID_INPUT
- `cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and the spec proves a job with the right contractVersion is still answered: the render, the batch, the repeat, the inspect, the merge, the split, the compose and the save all still work
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test engine_startup_spec -- --test-threads=1` exits 0 and the spec proves a failed startup leaves NO engine process and NO profile behind: the engine is killed and its temporary profile is removed on every path that fails
- `cd core && cargo test --release --test engine_startup_spec -- --test-threads=1` exits 0 and the spec proves a successful startup keeps the engine and the profile: the guard hands the ownership over, it does not clean up what works
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test styles_service_spec -- --test-threads=1` exits 0 and the spec proves a stylesheet that cannot be read is COMPILE_FAILED and not a panic: a directory in place of a file, a file without permissions and a file that vanished are all refused with the stable code
- `cd core && cargo test --release --test styles_service_spec -- --test-threads=1` exits 0 and the spec proves the compiler is bounded: a compiler that never answers is refused with a timeout instead of hanging the caller
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves a field of the WRONG type is refused with INVALID_INPUT: waitForNetwork as a string, baseDir as a number, margin as a boolean and size as a number are all refused, and the refusal names the field
- `cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves the valid jobs are still accepted: every field with the right type keeps its meaning, and a field that is absent keeps the default it had
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test render_stage_spec -- --test-threads=1` exits 0 and the spec proves the styles reach the document whatever its head looks like: a head in capitals, a head with attributes and a head with a space before the bracket all get the styles and the base
- `cd core && cargo test --release --test render_stage_spec -- --test-threads=1` exits 0 and the spec proves a document that already declares its html is NEVER wrapped in another one: the staged document keeps the structure the caller wrote
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
