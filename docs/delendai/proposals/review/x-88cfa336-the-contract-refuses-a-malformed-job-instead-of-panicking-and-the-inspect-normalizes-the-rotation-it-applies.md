---
id: x-88cfa336
title: "The contract refuses a malformed job instead of panicking, and the inspect normalizes the rotation it applies"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T21:17:48.831Z
last-transition-id: 7eb0f8df-4eeb-4318-a487-5104dd5a650a
last-correlation-id: 7eb0f8df-4eeb-4318-a487-5104dd5a650a
last-transition-from: in-progress
last-transition-at: 2026-12-05T21:40:32.729Z
shipped-in:
  - "a7b1fc1f090e"
  - "23b2fab1678dfa6bb0b559bd5dc34eed2ba83da1"
---

# x-88cfa336 — The contract refuses a malformed job instead of panicking, and the inspect normalizes the rotation it applies

## goal

A malformed job must be an ERROR, never a crash. Today a renderBatch whose documents array holds a number takes the worker down, and the inspect applies a rotation the way it is written instead of the way a reader applies it, so a page turned -90 degrees is reported with the wrong sides.

## why

An independent audit read the core and found two defects of the same kind: the truth is not what the code says it is. The renderBatch branch stamps the operation into every entry of the documents array, and stamping a number is a panic, not an error, so a caller that sends a number instead of a job takes the worker down instead of being answered. The inspect reports the box a reader sees, and it swaps the sides of a page turned 90 or 270 degrees, but it compares the rotation as it is written: a page turned -90 degrees is turned the same way a page turned 270 degrees is, and a page turned 450 degrees is turned the same way a page turned 90 degrees is. A reader applies the rotation modulo 360, so both of those pages are reported with the wrong sides.

## non-goals

- No registry publication (owner-gated)
- No change to the shape of the job contract: a valid job is still accepted as it is
- No change to the error codes: a malformed job is still INVALID_INPUT
- No change to the merge, the split or the compose

## slices

- global_gate: none

### S1 — The contract never panics on a malformed job
- **Status**: done
- **Files**: `new:core/tests/job_contract_spec.rs`
- **Gate**: type
- **Decisions**: Every entry of the documents array is checked to be an object BEFORE it is written to: the renderer stamps the operation into the document it is given, and stamping a number is a panic, not an error. A malformed entry is refused with INVALID_INPUT, the same code the other malformed jobs get, and the refusal names the entry. The repeat branch removes its repeat key without unwrapping, because the job it edits is a job it has already proved to be an object. SOURCE FILE: `core/src/contract/job_contract.rs` (the renderBatch branch and the repeat branch). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/contract/job_contract.rs` is read as `src/contract/job_contract.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves a job whose documents array holds a number is refused with INVALID_INPUT and the worker does not panic"
  - "`cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves a job whose documents array holds a string, a boolean, an array and a null is refused the same way, with the same code"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":49286,"agent":"qwen-4-max","at":"2026-12-05T21:34:16.286Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-88cfa336-S1/contract-panic","wallMs":49286}
- shipped-in: `a7b1fc1f090e`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at a7b1fc1f090e, validate exit 0 and tests 129/129 claimed, no recorded run cited; acceptance 3/3: (1) verified: command exited 0; the spec reported 4 passed, 0 failed, including the numeric malformed entry and planner survival tests (2) verified: command exited 0; every_malformed_document_is_refused_the_same_way covered string, boolean, array and null with INVALID_INPUT and reported 4 passed, … (3) verified: command exited 0; the full core suite reported 129 passed, 0 failed — Verified shipped commit a7b1fc1f090e and the proposal non-goals. The malformed-entry checks and planner test pass; full core suite is green. No non-goal regression found.

### S2 — The inspect normalizes the rotation it applies
- **Status**: done
- **Files**: `core/tests/inspect_geometry_spec.rs`
- **Gate**: type
- **Decisions**: The rotation a page inherits is NORMALIZED before it is applied: a reader turns the page by the rotation modulo 360, so -90 is 270 and 450 is 90. The inspect reports the box a reader SEES, so it applies the normalized rotation: a page turned -90 degrees shows its sides the other way round, exactly like a page turned 270 degrees. SOURCE FILE: `core/src/pdf/pdf_service.rs` (the helper that computes the physical box). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/pdf/pdf_service.rs` is read as `src/pdf/pdf_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect reports the same size for a page turned -90 degrees as for one turned 270 degrees, and the same size for a page turned 450 degrees as for one turned 90 degrees"
  - "`cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect still reports the size it reported before: a page turned 0, 90, 180 or 270 degrees keeps its size"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":37685,"agent":"qwen-4-max","at":"2026-12-05T21:40:31.685Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-88cfa336-S2/inspect-rotation","wallMs":37685}
- shipped-in: `3dc152ce2b96`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 23b2fab1678d, validate exit 0 and tests 129/129 claimed, no recorded run cited; acceptance 3/3: (1) verified: command exited 0; the rotation normalization spec passed, reporting 7 passed and 0 failed, with both angle pairs asserted equal (2) verified: command exited 0; the preservation spec passed for 0, 90, 180 and 270 degrees; geometry spec reported 7 passed and 0 failed (3) verified: command exited 0; the full core suite reported 129 passed, 0 failed — Verified shipped commit 23b2fab1678d and the proposal non-goals. Rotation modulo 360 satisfies both equivalence pairs; existing cardinal rotations retain their sizes; full core suite is green. No non-goal regression found.

## acceptance

- `cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves a job whose documents array holds a number is refused with INVALID_INPUT and the worker does not panic
- `cd core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and the spec proves a job whose documents array holds a string, a boolean, an array and a null is refused the same way, with the same code
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect reports the same size for a page turned -90 degrees as for one turned 270 degrees, and the same size for a page turned 450 degrees as for one turned 90 degrees
- `cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect still reports the size it reported before: a page turned 0, 90, 180 or 270 degrees keeps its size
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
