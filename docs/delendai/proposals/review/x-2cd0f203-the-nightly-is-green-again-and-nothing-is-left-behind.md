---
id: x-2cd0f203
title: "The nightly is green again, and nothing is left behind"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T13:23:01.319Z
last-transition-id: aef451c9-094e-4583-b897-4bd24e68c8e0
last-correlation-id: aef451c9-094e-4583-b897-4bd24e68c8e0
last-transition-from: in-progress
last-transition-at: 2026-12-06T14:11:09.227Z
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
- **Status**: review
- **Files**: `tools/scripts/rust/engine-parity.script.ts`
- **Gate**: type
- **Decisions**: The recorded oracle shape is the shape the engine ANSWERS: available, path, version, policy and state. The gate checks that the keys are exactly those and that the state's VALUE is one the engine can answer (missing, unverified, verified, revoked, corrupted) — a shape with a plausible but impossible state is a failure too. The negative states are proved, not assumed: an empty home answers 'missing', and a tampered install answers 'corrupted' or 'unverified' instead of 'verified'. SOURCE FILE: `tools/scripts/rust/engine-parity.script.ts` (the recorded oracle shape and the status checks). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `tools/scripts/rust/engine-parity.script.ts` is read as `scripts/rust/engine-parity.script.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the gate itself: `bun run test:engine` exits 0.
- acceptance:
  - "`bun run test:engine` exits 0 and the gate proves the status shape is the one the engine answers: the five keys (available, path, version, policy, state) and no other"
  - "`bun run test:engine` exits 0 and the gate proves the states the engine can answer: an empty home answers `missing`, and a tampered install answers a state that is NOT `verified`"
  - "`bun run test:engine` exits 0 and the gate proves the recorded oracle is a CONSTANT of the core: the shape it checks is the shape the core's status emits"
- ledger: {"activeMs":95261,"agent":"qwen-4-max","at":"2026-12-06T13:57:38.261Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-2cd0f203-S1/engine-parity-shape","wallMs":95261}
- shipped-in: `b971bde26488`
- review-state: in_review
- review-implementer: qwen-4-max

### S2 — The compiler's whole tree dies with the compiler, and the temporary directories are owned
- **Status**: review
- **Files**: `new:core/tests/process_guard_spec.rs`
- **Gate**: type
- **Decisions**: The compiler is started in its OWN PROCESS GROUP and the GROUP is killed when the deadline passes: killing the process that was started does not stop its descendants, and the descendants (docker, the compiler) hold the pipes open, so the reader threads can block forever. The temporary directories of the styles service are owned by a guard that removes them when the scope ends, whether the work succeeded or failed: the directory was created before the read that can fail, so the failure left it behind. SOURCE FILE: `core/src/styles/styles_service.rs` (the compiler's process and its staging directories). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/styles/styles_service.rs` is read as `src/styles/styles_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/process_guard_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test process_guard_spec -- --test-threads=1` exits 0 and the spec proves the compiler's DESCENDANTS die with it: a compiler that starts a child is refused at its deadline and the child is gone with it"
  - "`cd core && cargo test --release --test process_guard_spec -- --test-threads=1` exits 0 and the spec proves no temporary directory is abandoned: a stylesheet that cannot be read leaves NO directory behind"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":74936,"agent":"qwen-4-max","at":"2026-12-06T14:11:08.936Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-2cd0f203-S2/process-group-guard","wallMs":726936}
- shipped-in: `fa2300ae111b`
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
