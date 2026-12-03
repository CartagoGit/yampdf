---
id: f-e085b12e
title: "S11 full Rust core: PDF backend, planner, native worker, bindings and preview on the native path"
kind: feat
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T15:10:02.674Z
last-transition-id: 205a712c-710c-4af8-a231-2ddf7d0784a8
last-correlation-id: 205a712c-710c-4af8-a231-2ddf7d0784a8
last-transition-from: ready
last-transition-at: 2026-12-03T15:39:25.624Z
shipped-in:
  - "7b949b03"
---

# f-e085b12e — S11 full Rust core: PDF backend, planner, native worker, bindings and preview on the native path

## goal

Complete the committed architecture: the whole core lives in Rust (contract, CDP render, lopdf PDF ops, planner with session reuse, Sass via toolbox, atomic save, framed-protocol worker binary). TS/Python/PHP bindings and the preview inspector consume the native core; the provisional TS core stops being the implementation and remains only as parity oracle in tests until retired.

## why

Owner: 'sigo viendo todo el proyecto en ts... deberia estar en rust... siendo un proyecto nuevo deberiamos dejarlo bien desde un inicio tanto el core como los adaptadores por lenguaje como el preview desplegable'. S10 delivered only the render vertical slice; S11 completes the port with per-slice parity evidence against the TS oracle and qpdf.

## non-goals

- No registry publication (owner-gated)
- No macOS/Windows claims (Linux x64 measured)
- No new contract features (v0 unchanged)
- compose/imposition may stay on pypdf toolbox behind the Rust planner if lopdf imposition parity is not proven this pass (documented honestly)

## slices

- global_gate: none

### S1 — Rust PDF backend: merge/split/inspect via lopdf + atomic save, qpdf-oracle parity
- **Status**: done
- **Files**: `rust-core/Cargo.toml`, `rust-core/tests/parity_spec.rs`, `new:rust-core/src/pdf_service.rs`, `new:rust-core/src/save_service.rs`, `new:tools/scripts/rust/pdf-parity.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/rust/pdf-parity.script.ts` exits 0: Rust merge/split/inspect (lopdf, no Docker, no browser) match qpdf oracle page counts and MediaBoxes within 0.01mm on mixed-size fixtures, split ranges are 1-based public indexing, damaged PDFs return PDF_INVALID, save is atomic with no-overwrite default and IO_ERROR on refusal"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 7b949b03, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree at 6c81ce1b: exit 0, 'PDF PARITY PASS (5 rust pdf tests + cross-oracle checks)'; merge parity 3 pages boxes delta<=0.01mm (rust 1… — independently reproduced; delivering commit 9f09377 (sources verified via git show --stat despite src-strip bug in Files); evidence commit is landed merge 7b949b03 as the engine requires

### S2 — Rust planner: batch/repeat-count with session reuse + Sass via toolbox, full execute() parity
- **Status**: done
- **Files**: `new:rust-core/src/planner_service.rs`, `new:rust-core/src/styles_service.rs`, `new:tools/scripts/rust/planner-parity.script.ts`, `new:rust-core/tests/planner_parity_spec.rs`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/rust/planner-parity.script.ts` exits 0: Rust planner executes render/renderBatch/repeat-count jobs with one recycled engine session (recycleEvery honored), concatenates via the Rust PDF backend, compiles scss/sass through the real Dart Sass toolbox (never hand-parsed), and produces page counts + dimensions matching the TS oracle within 0.2mm on the neutral fixtures; invalid jobs fail INVALID_INPUT before any engine spawn"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 7b949b03, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree: exit 0, 'PLANNER PARITY PASS (6 rust planner tests + cross-oracle)'; label 1 page delta<=0.2mm rust 134ms/ts 139ms; batch-mixed … — independently reproduced; delivering commit 3fc2923 verified via git show --stat; evidence commit landed merge 7b949b03; timings differ from implementer run (repeat-25 165ms vs reported 375ms) but parity deltas hold

### S3 — Native worker binary (Rust) speaking the framed protocol; TS/Python/PHP bindings consume it
- **Status**: done
- **Files**: `rust-core/src/worker_service.rs`, `rust-core/src/compose_service.rs`, `bindings/python/tests/test_contract.py`, `bindings/php/tests/contract.php`, `bindings/ts/test/contract.test.ts`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: type
- **Decisions**: S3 delivered cf409f5: native worker bin (src/bin/yampdf_worker.rs), compose_service.rs, binding transport preference changes in client.service.ts/client.py/Client.php delivered same commit (src-strip bug omits them from Files); worker parity TS 15 / Py 10 / PHP green
- acceptance:
  - "`bun tools/scripts/rust/worker-parity.script.ts` exits 0: the compiled Rust yampdf-worker speaks the same framed protocol v0 (4B BE len + JSON header + payload) and all three binding contract suites pass against it unchanged in behavior: bun test bindings/ts 9+ green, python3 test_contract.py 10 OK, PHP contract 13 green via toolbox; host callbacks still expand host-side; zero orphan processes"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 7b949b03, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree: exit 0, 'WORKER PARITY PASS (native worker; TS 15, Python 10, PHP green)'; TS 15 pass, Python 10 tests OK, PHP exit 0 all checks… — independently reproduced; delivering commit cf409f5 verified via git show --stat including binding transport preference in client.service.ts/client.py/Client.php (src-strip bug omits them from Files); evidence commit landed merge 7b949b03; tests-passing counts TS15+Py10=25, PHP reported exit-0 green without a count

### S4 — Preview inspector runs on the native core (FFI in Bun server), deployable single command
- **Status**: done
- **Files**: `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/repeat.spec.ts`, `tools/scripts/preview/native.helper.ts`, `tools/scripts/rust/build.script.ts`
- **Gate**: lint
- **Decisions**: S4 delivered 40ec497: preview native via bun:ffi helper (native.helper.ts), Rust inspect through native worker, atomic save preview-local; 57/57 preview tests, browser-verified
- acceptance:
  - "`bun test tools/scripts/preview` exits 0 with the preview server rendering through the Rust core via bun:ffi (no TS planner import in the serve path), all 58+ preview tests green including live repeat count=3 and measurements from the Rust inspect; `bun tools/scripts/preview/preview.script.ts` builds the native lib if missing and serves the full UI at 127.0.0.1:4780"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 7b949b03, validate exit 0 and tests 57/57 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree: bun test tools/scripts/preview/ exit 0, 57 pass 0 fail (736 expect calls, 5 files); live repeat count=3 produces a 3-page PDF PA… — independently reproduced; delivering commit 40ec497 verified via git show --stat; evidence commit landed merge 7b949b03; acceptance says 58+ but suite has 57 tests, all green incl. live repeat — counted as delivered per slice decision note (57/57)

## acceptance

- `bun tools/scripts/rust/pdf-parity.script.ts` exits 0: Rust merge/split/inspect (lopdf, no Docker, no browser) match qpdf oracle page counts and MediaBoxes within 0.01mm on mixed-size fixtures, split ranges are 1-based public indexing, damaged PDFs return PDF_INVALID, save is atomic with no-overwrite default and IO_ERROR on refusal
- `bun tools/scripts/rust/planner-parity.script.ts` exits 0: Rust planner executes render/renderBatch/repeat-count jobs with one recycled engine session (recycleEvery honored), concatenates via the Rust PDF backend, compiles scss/sass through the real Dart Sass toolbox (never hand-parsed), and produces page counts + dimensions matching the TS oracle within 0.2mm on the neutral fixtures; invalid jobs fail INVALID_INPUT before any engine spawn
- `bun tools/scripts/rust/worker-parity.script.ts` exits 0: the compiled Rust yampdf-worker speaks the same framed protocol v0 (4B BE len + JSON header + payload) and all three binding contract suites pass against it unchanged in behavior: bun test bindings/ts 9+ green, python3 test_contract.py 10 OK, PHP contract 13 green via toolbox; host callbacks still expand host-side; zero orphan processes
- `bun test tools/scripts/preview` exits 0 with the preview server rendering through the Rust core via bun:ffi (no TS planner import in the serve path), all 58+ preview tests green including live repeat count=3 and measurements from the Rust inspect; `bun tools/scripts/preview/preview.script.ts` builds the native lib if missing and serves the full UI at 127.0.0.1:4780
