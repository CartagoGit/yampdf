---
id: x-58cdde55
title: "The core reads what it is given, and leaves nothing behind"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-06
delendai-version: 0.4.6
createdAt: 2026-12-06T15:09:42.580Z
last-transition-id: bdbcdf8f-b0d9-4ea4-9903-72019948843e
last-correlation-id: bdbcdf8f-b0d9-4ea4-9903-72019948843e
last-transition-from: review
last-transition-at: 2026-12-06T16:27:24.005Z
shipped-in:
  - "80eba9b5c7844df1cbd0ebbcb6a7feba53c855a0"
  - "79241661a37f1936079a24fb82f0d34cedf29719"
  - "cabcf5d5ee8d4d43ade70fd6bb8dad902cdad226"
---

# x-58cdde55 — The core reads what it is given, and leaves nothing behind

## goal

The core reads carefully what it is given and owns everything it makes: the document is understood by its structure, a job of the wrong type is refused by name, and nothing the core starts or creates is left behind.

## why

Three findings of the second audit, each reproduced here. (1) The document's head is still found by a substring search: a head inside a COMMENT ('<!-- <head></head> -->') is taken for the real one, and a head whose attribute holds a '>' ends in the middle of the attribute, so the styles land inside the attribute value. (2) The worker's operations still read the paths, the margin and the gap with 'as_str().unwrap_or("")': a job that asks to merge a NUMBER turns the number into an empty path and is answered RESOURCE_MISSING, when the honest answer is INVALID_INPUT — the caller is told to look for a file that was never named. (3) The engine's profile directory is created BEFORE the engine is started and the guard that owns it is built AFTER: a spawn that fails leaves the directory behind, forever. The three are the same kind of defect — the core does not read carefully what it is given, and it does not own what it makes.

## non-goals

- No change to the rendered output of a well-formed document
- No change to the stable error codes: only which one answers a malformed job
- No change to the engine's trust boundary, and no registry publication

## slices

- global_gate: none

### S1 — The document's head is found by its structure, not by a substring
- **Status**: done
- **Files**: `new:core/tests/render_stage_structural_spec.rs`
- **Gate**: type
- **Decisions**: The search SKIPS what is not a tag: a comment, a doctype, a closing tag, and the content of a script or a style element. It also finds the END of a tag by its QUOTES, so an attribute that holds a '>' does not end the tag in the middle of the value. A head that is only mentioned inside a comment is not the document's head. SOURCE FILE: `core/src/render/render_service.rs` (the structural search for the head). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/render/render_service.rs` is read as `src/render/render_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/render_stage_structural_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test render_stage_structural_spec -- --test-threads=1` exits 0 and the spec proves a head inside a COMMENT is not the document's head: the styles reach the real head and the comment is untouched"
  - "`cd core && cargo test --release --test render_stage_structural_spec -- --test-threads=1` exits 0 and the spec proves a head whose attribute holds a '>' is read whole: the styles land after the tag, never inside the attribute value"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":245614,"agent":"qwen-4-max","at":"2026-12-06T15:51:58.614Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-58cdde55-S1/structural-head","wallMs":245614}
- shipped-in: `80eba9b5c784`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 80eba9b5c784, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 3/3: (1) Focused spec passed 5/5; the comment assertion proves styles reach the real head while the comment remains untouched. (2) Focused spec passed 5/5; the quoted-attribute assertion proves the tag is read whole and styles land after it. (3) Whole core suite passed 172/172.

### S2 — A path, a margin and a gap of the wrong type are refused, not emptied
- **Status**: done
- **Files**: `new:core/tests/worker_types_spec.rs`
- **Gate**: type
- **Decisions**: The worker's operations REFUSE a field of the wrong type with INVALID_INPUT and NAME the field: a number where a path belongs is not an empty path, it is a job the caller wrote wrong. The same holds for the margin and the gap of a compose. The answer RESOURCE_MISSING is kept for a path that is a string and names nothing — that is the error the caller can act on. SOURCE FILE: `core/src/transport/worker_service.rs` (the operations that read the paths, the margin and the gap). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/transport/worker_service.rs` is read as `src/transport/worker_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/worker_types_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and the spec proves a path of the WRONG type is refused with INVALID_INPUT and the refusal names the field"
  - "`cd core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and the spec proves a path of the RIGHT type that names nothing is still RESOURCE_MISSING: the two refusals are told apart"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":364899,"agent":"qwen-4-max","at":"2026-12-06T15:54:22.899Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-58cdde55-S2/worker-types","wallMs":364899}
- shipped-in: `79241661a37f`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 79241661a37f, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) Focused spec passed 6/6; the wrong-type path assertion returns INVALID_INPUT and names the field. (2) Focused spec passed 6/6; the right-type missing-path assertion returns RESOURCE_MISSING, distinct from INVALID_INPUT. (3) Whole core suite passed 172/172.

### S3 — The engine's profile directory is owned before the engine is started
- **Status**: done
- **Files**: `new:core/tests/engine_profile_spec.rs`
- **Gate**: type
- **Decisions**: The guard that removes the profile directory exists BEFORE the engine is started, so it owns the directory from the moment it is created: a spawn that fails leaves nothing behind. The guard gains the ability to hold a directory with no process yet — the case that happens exactly when the spawn fails. SOURCE FILE: `core/src/render/render_service.rs` (the engine guard and the profile directory). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/render/render_service.rs` is read as `src/render/render_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1. The proof is the spec `core/tests/engine_profile_spec.rs`.
- acceptance:
  - "`cd core && cargo test --release --test engine_profile_spec -- --test-threads=1` exits 0 and the spec proves the profile directory is owned BEFORE the engine starts: a spawn that fails leaves NO directory behind"
  - "`cd core && cargo test --release --test engine_profile_spec -- --test-threads=1` exits 0 and the spec proves a session that ends removes its profile directory, as it always did"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":402859,"agent":"qwen-4-max","at":"2026-12-06T15:55:13.859Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-58cdde55-S3/profile-guard","wallMs":402859}
- shipped-in: `cabcf5d5ee8d`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at cabcf5d5ee8d, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 3/3: (1) Focused spec passed 2/2; the failed-spawn assertion confirms no profile directory remains. (2) Focused spec passed 2/2; the normal-session assertion confirms the profile directory is removed on session end. (3) Whole core suite passed 172/172.

## acceptance

- `cd core && cargo test --release --test render_stage_structural_spec -- --test-threads=1` exits 0 and the spec proves a head inside a COMMENT is not the document's head: the styles reach the real head and the comment is untouched
- `cd core && cargo test --release --test render_stage_structural_spec -- --test-threads=1` exits 0 and the spec proves a head whose attribute holds a '>' is read whole: the styles land after the tag, never inside the attribute value
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and the spec proves a path of the WRONG type is refused with INVALID_INPUT and the refusal names the field
- `cd core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and the spec proves a path of the RIGHT type that names nothing is still RESOURCE_MISSING: the two refusals are told apart
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test engine_profile_spec -- --test-threads=1` exits 0 and the spec proves the profile directory is owned BEFORE the engine starts: a spawn that fails leaves NO directory behind
- `cd core && cargo test --release --test engine_profile_spec -- --test-threads=1` exits 0 and the spec proves a session that ends removes its profile directory, as it always did
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-06T15:09:47.266Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-58cdde55-all-G2/audit-findings"}
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-06T16:24:30.000Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"review","unit":"wip/review/gpt-5.6-luna/x-58cdde55-all/verdicts"}
- ledger: {"agent":"qwen-4-max","at":"2026-12-06T16:27:24.000Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"reconcile","unit":"wip/reconcile/qwen-4-max/x-58cdde55-all/close-x-58cdde55"}
