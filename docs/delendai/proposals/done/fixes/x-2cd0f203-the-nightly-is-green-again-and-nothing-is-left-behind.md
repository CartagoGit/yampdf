---
id: x-2cd0f203
title: "The nightly is green again, and nothing is left behind"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T13:23:01.319Z
last-transition-id: a17d8353-e257-4065-9c1b-5de4145d8eb5
last-correlation-id: a17d8353-e257-4065-9c1b-5de4145d8eb5
last-transition-from: review
last-transition-at: 2026-12-06T16:04:29.587Z
shipped-in:
  - "5c8e5fa"
  - "a0b3d67"
---

# x-2cd0f203 — The nightly is green again, and nothing is left behind

## goal

The nightly is green again, the engine parity gate knows the contract the core answers, and a job leaves NOTHING behind: no process of its tree survives it and no temporary directory is abandoned.

## why

The nightly fails with 'ENGINE PARITY FAIL: status keys differ from recorded oracle shape': the engine manager answers with FIVE fields (available, path, version, policy and the new state) and the parity gate still expects the four it recorded. The field is not removed to make a test pass — the state is a real answer about the installed bytes — so the CONTRACT of the parity gate is updated instead, and it now checks the states the engine can answer, the negative ones included. The same audit found two real leaks of the same kind: the Sass compiler is killed but its DESCENDANTS (docker, the compiler itself) can survive it, and the temporary directories of the styles service are abandoned when the read that follows their creation fails. Both are fixed with the same RAII discipline the engine already uses, and the whole process tree of a job is proved to die with it.

## non-goals

- No change to the engine's status contract: the state field stays and the gate learns it
- No change to the engine's trust boundary: the digest is still compared before anything runs
- No change to the Sass compiler's output or to the CSS it produces
- No registry publication and no native macOS/Windows runners (owner-gated)

## slices

- global_gate: none

### S1 — The parity gate knows the engine's status and the states it can answer
- **Status**: done
- **Files**: `tools/scripts/rust/engine-parity.script.ts`
- **Gate**: type
- **Decisions**: The recorded oracle shape is the shape the engine ANSWERS: available, path, version, policy and state. The gate checks that the keys are exactly those and that the state's VALUE is one the engine can answer (missing, unverified, verified, revoked, corrupted) — a shape with a plausible but impossible state is a failure too. The negative states are proved, not assumed: an empty home answers 'missing', and a tampered install answers 'corrupted' or 'unverified' instead of 'verified'. SOURCE FILE: `tools/scripts/rust/engine-parity.script.ts` (the recorded oracle shape and the status checks). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `tools/scripts/rust/engine-parity.script.ts` is read as `scripts/rust/engine-parity.script.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the gate itself: `bun run test:engine` exits 0.
- acceptance:
  - "`bun run test:engine` exits 0 and the gate proves the status shape is the one the engine answers: the five keys (available, path, version, policy, state) and no other"
  - "`bun run test:engine` exits 0 and the gate proves the states the engine can answer: an empty home answers `missing`, and a tampered install answers a state that is NOT `verified`"
  - "`bun run test:engine` exits 0 and the gate proves the recorded oracle is a CONSTANT of the core: the shape it checks is the shape the core's status emits"
- ledger: {"activeMs":95261,"agent":"qwen-4-max","at":"2026-12-06T13:57:38.261Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-2cd0f203-S1/engine-parity-shape","wallMs":95261}
- shipped-in: `a0b3d6739939`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at a0b3d6739939, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 3/3: (1) `bun run test:engine` exited 0 and printed `· status shape parity (empty home)`. The delivered gate constructs the recorded five-key status oracle and asserts … (2) `bun run test:engine` exited 0 and printed `· empty home answers 'missing'`, `· verified provisioning OK (..., state 'verified')`, and `· tampered bytes answer… (3) `bun run test:engine` exited 0 and printed `· the oracle is the core's contract (5 keys, 5 states)`. The delivered gate's `coreStatusContract()` reads `core/sr… — Independent review of x-2cd0f203/S1 delivered by qwen-4-max at a0b3d6739939b81302efb2e63c231ce68edbb5ce. The worktree was clean and the delivered proposal/files were read with git show at that commit. `bun run test:engine:status` exited 0 with no download and proved the pin, five-key status shape, empty-home missing state, and core-derived five-key/five-state contract. `bun run test:engine` exited 0 and proved offline refusal, tampered digest rejection, real verified provisioning, idempotent ensure, and tampered bytes reporting corrupted rather than verified. Both requested proof commands passed: 2/2. Implementer: qwen-4-max; reviewer: gpt-5.6-luna.

### S2 — The compiler's whole tree dies with the compiler, and the temporary directories are owned
- **Status**: done
- **Files**: `new:core/tests/process_guard_spec.rs`
- **Gate**: type
- **Decisions**: The compiler is started in its OWN PROCESS GROUP and the GROUP is killed when the deadline passes: killing the process that was started does not stop its descendants, and the descendants (docker, the compiler) hold the pipes open, so the reader threads can block forever. The temporary directories of the styles service are owned by a guard that removes them when the scope ends, whether the work succeeded or failed: the directory was created before the read that can fail, so the failure left it behind. SOURCE FILE: `core/src/styles/styles_service.rs` (the compiler's process and its staging directories). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/styles/styles_service.rs` is read as `src/styles/styles_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/process_guard_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test process_guard_spec -- --test-threads=1` exits 0 and the spec proves the compiler's DESCENDANTS die with it: a compiler that starts a child is refused at its deadline and the child is gone with it"
  - "`cd core && cargo test --release --test process_guard_spec -- --test-threads=1` exits 0 and the spec proves no temporary directory is abandoned: a stylesheet that cannot be read leaves NO directory behind"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":74936,"agent":"qwen-4-max","at":"2026-12-06T14:11:08.936Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-2cd0f203-S2/process-group-guard","wallMs":726936}
- shipped-in: `5c8e5fa`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 5c8e5fa, validate exit 0 and tests 166/166 claimed, no recorded run cited; acceptance 3/3: (1) cd core && cargo test --release --test process_guard_spec -- --test-threads=1 exited 0; focused process_guard_spec reported 5 passed, 0 failed, including desce… (2) cd core && cargo test --release --test process_guard_spec -- --test-threads=1 exited 0; focused process_guard_spec reported 5 passed, 0 failed, including style… (3) cd core && cargo test --release -- --test-threads=1 exited 0; whole core suite reported 166 passed, 0 failed (including 0 doc-test failures). — Independent verification: focused process guard and full Rust core suite passed.

### S3 — The PR CI checks the engine's contract without downloading the engine
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/rust/engine-parity.script.ts`, `package.json`
- **Gate**: type
- **Decisions**: The engine's status contract broke the NIGHTLY and nobody saw it until then: the PR CI runs the Rust suite and the fixtures, but never the gate that compares the engine's answer with the recorded oracle. The gate is now SPLIT: a cheap half that checks the pin and the status contract (the shape and the states, positive and negative) needs no download, and it runs in the PR CI on every change that touches the engine manager; the expensive half (the real provisioning, the tampered digest, the idempotence) stays in the nightly and the release. The cheap half is the one that would have caught this. SOURCE FILE: `tools/scripts/rust/engine-parity.script.ts` (the gate) and `.github/workflows/pr.yml` (the job). The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `tools/scripts/rust/engine-parity.script.ts` is read as `scripts/rust/engine-parity.script.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the gate itself: `bun run test:engine:status` exits 0.
- acceptance:
  - "`bun run test:engine:status` exits 0 and the gate proves the status contract WITHOUT downloading the engine: the pin and the five keys and the states it can answer"
  - "the pull-request workflow runs the cheap gate in the job that runs the Rust core tests, so a change to the engine manager's answer is refused by the PR and not by the nightly"
  - "`bun run test:engine` exits 0 and the expensive gate still proves the real provisioning, the tampered digest and the idempotence"
- ledger: {"activeMs":53812,"agent":"qwen-4-max","at":"2026-12-06T14:42:16.812Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-2cd0f203-S3/pr-ci-engine-contract","wallMs":53812}
- shipped-in: `a0b3d67`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at a0b3d67, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run test:engine:status exited 0 with no provisioning/download in the status-only run; output reported the pin, 5 keys, 5 states, empty-home missing, and EN… — Independent verification: cheap status gate, PR core-suite placement, and full parity gate passed.

### S4 — The PR CI checks the engine's contract without downloading the engine
- **Status**: retired
- **Retired**: the slice was added twice by mistake; the first copy carries the work
- **DependsOn**: [S1, S3]
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/rust/engine-parity.script.ts`, `package.json`
- **Gate**: type
- **Decisions**: The engine's status contract broke the NIGHTLY and nobody saw it until then: the PR CI runs the Rust suite and the fixtures, but never the gate that compares the engine's answer with the recorded oracle. The gate is now SPLIT: a cheap half that checks the pin and the status contract (the shape and the states, positive and negative) needs no download, and it runs in the PR CI on every change that touches the engine manager; the expensive half (the real provisioning, the tampered digest, the idempotence) stays in the nightly and the release. The cheap half is the one that would have caught this. SOURCE FILE: `tools/scripts/rust/engine-parity.script.ts` (the gate) and `.github/workflows/pr.yml` (the job). The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `tools/scripts/rust/engine-parity.script.ts` is read as `scripts/rust/engine-parity.script.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the gate itself: `bun run test:engine:status` exits 0.
- acceptance:
  - "`bun run test:engine:status` exits 0 and the gate proves the status contract WITHOUT downloading the engine: the pin and the five keys and the states it can answer ;; the pull-request workflow runs the cheap gate in the job that runs the Rust core tests, so a change to the engine manager's answer is refused by the PR and not by the nightly ;; `bun run test:engine` exits 0 and the expensive gate still proves the real provisioning, the tampered digest and the idempotence"
- review-state: in_review
- review-implementer: qwen-4-max

### S5 — The PR CI checks the engine's contract without downloading the engine
- **Status**: retired
- **Retired**: the slice was added twice by mistake; the first copy carries the work
- **DependsOn**: [S1, S3, S4]
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/rust/engine-parity.script.ts`, `package.json`
- **Gate**: type
- **Decisions**: The engine's status contract broke the NIGHTLY and nobody saw it until then: the PR CI runs the Rust suite and the fixtures, but never the gate that compares the engine's answer with the recorded oracle. The gate is now SPLIT: a cheap half that checks the pin and the status contract (the shape and the states, positive and negative) needs no download, and it runs in the PR CI on every change that touches the engine manager; the expensive half (the real provisioning, the tampered digest, the idempotence) stays in the nightly and the release. The cheap half is the one that would have caught this. SOURCE FILE: `tools/scripts/rust/engine-parity.script.ts` (the gate) and `.github/workflows/pr.yml` (the job). The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `tools/scripts/rust/engine-parity.script.ts` is read as `scripts/rust/engine-parity.script.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the gate itself: `bun run test:engine:status` exits 0.
- acceptance:
  - "`bun run test:engine:status` exits 0 and the gate proves the status contract WITHOUT downloading the engine: the pin and the five keys and the states it can answer ;; the pull-request workflow runs the cheap gate in the job that runs the Rust core tests, so a change to the engine manager's answer is refused by the PR and not by the nightly ;; `bun run test:engine` exits 0 and the expensive gate still proves the real provisioning, the tampered digest and the idempotence"
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun run test:engine` exits 0 and the gate proves the status shape is the one the engine answers: the five keys (available, path, version, policy, state) and no other
- `bun run test:engine` exits 0 and the gate proves the states the engine can answer: an empty home answers `missing`, and a tampered install answers a state that is NOT `verified`
- `bun run test:engine` exits 0 and the gate proves the recorded oracle is a CONSTANT of the core: the shape it checks is the shape the core's status emits
- `cd core && cargo test --release --test process_guard_spec -- --test-threads=1` exits 0 and the spec proves the compiler's DESCENDANTS die with it: a compiler that starts a child is refused at its deadline and the child is gone with it
- `cd core && cargo test --release --test process_guard_spec -- --test-threads=1` exits 0 and the spec proves no temporary directory is abandoned: a stylesheet that cannot be read leaves NO directory behind
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-06T13:23:05.912Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-2cd0f203-all-G2/nightly-and-orphans"}
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-06T15:35:38.000Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"review","unit":"wip/review/gpt-5.6-luna/batch-all-G4/verdicts"}
- ledger: {"agent":"qwen-4-max","at":"2026-12-06T16:04:30.000Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"reconcile","unit":"wip/reconcile/qwen-4-max/x-2cd0f203-all-G2/fix-acceptance"}
