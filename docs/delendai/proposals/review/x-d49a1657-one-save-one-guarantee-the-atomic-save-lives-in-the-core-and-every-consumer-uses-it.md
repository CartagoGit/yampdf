---
id: x-d49a1657
title: "One save, one guarantee — the atomic save lives in the core and every consumer uses it"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T20:22:18.298Z
last-transition-id: b27f8869-197f-4e63-9194-2946c21a49b7
last-correlation-id: b27f8869-197f-4e63-9194-2946c21a49b7
last-transition-from: in-progress
last-transition-at: 2026-12-05T11:43:54.303Z
shipped-in:
  - "9859075aa434"
  - "20ef1aa16f30"
  - "1dc33fea26e7"
---

# x-d49a1657 — One save, one guarantee — the atomic save lives in the core and every consumer uses it

## goal

The atomic, no-overwrite save must be ONE implementation in the core, reached by every consumer. Today the core's save is atomic (an exclusive create) while the TypeScript binding, the Python binding, the PHP binding and the preview each keep their own copy, and every one of those copies decides "the target does not exist" with an existence check and then renames over it: a writer that appears in between is silently replaced. The core's guarantee must be the one every consumer gets.

## why

An independent audit compared the four save implementations against the core's and found that the fix that made the core atomic never reached the public API of the product: TypeScript (`bindings/ts/src/index.ts`), Python (`bindings/python/src/yampdf/client.py`), PHP (`bindings/php/src/functions.php`) and the preview (`tools/scripts/preview/preview.script.ts`) each still do `exists()` + `rename()`. That contradicts the project's own principle — one Rust core, thin adapters — and the audit's conclusion is exactly right: a Rust save that is safe while the public save is not is a guarantee nobody gets. The audit also noted that the core's `create_new` fallback can leave a PARTIAL file when the write fails midway: the file exists but is not the whole PDF.

## non-goals

- No registry publication (owner-gated)
- No change to the job contract (the neutral job JSON) — the save is a transport operation, not a job
- No change to the public signature of `save(pdf, path, opts)` in any binding: the same call keeps working, it is the implementation that moves
- No new dependency in core/
- No change to the worker's framed protocol VERSION for existing operations

## slices

- global_gate: lint

### S1 — The worker exposes the core's atomic save
- **Status**: done
- **Files**: `core/tests/worker_save_spec.rs`
- **Gate**: type
- **Decisions**: The save is a TRANSPORT operation, not a job: it takes bytes and a path, so it does not touch the neutral job contract. The worker gains one operation in its existing JSON-line protocol (`operation: "save"` with `path`, `bytesBase64` and `overwrite`), and the answer is the resolved absolute path or the stable diagnostic JSON. The bytes travel base64-encoded because the worker's input is JSON lines and a PDF as a JSON array of numbers would cost more than the document itself; base64 is already a dependency of the core, so no new dependency is added. The worker keeps the same guarantees as the core's save because it CALLS the core's save: there is no second implementation to drift. The worker still spawns per call — a library never starts a server. SOURCE FILES: the slice's source is `core/src/transport/worker_service.rs` (the `save` branch of the dispatcher) and its test is `core/tests/worker_save_spec.rs`. The source path is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/transport/worker_service.rs` is read as `src/transport/worker_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test worker_save_spec -- --test-threads=1` exits 0 and the spec proves the worker writes the bytes through the core's atomic save: a refused overwrite answers IO_ERROR and the existing file keeps its bytes"
  - "`cd core && cargo test --release --test worker_save_spec -- --test-threads=1` proves the worker refuses a path whose directory does not exist with RESOURCE_MISSING, the same stable code the core's save uses"
  - "`cd core && cargo test --release --test worker_save_spec -- --test-threads=1` proves the worker's save is the CORE's save and not a second implementation: the bytes land through `yampdf::save_service::save`, so the atomic-create guarantee is the core's"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the existing worker parity specs keep passing)"
- shipped-in: `9859075aa434`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 9859075aa434, validate exit 0 and tests 104/104 claimed, no recorded run cited; acceptance 4/4: (1) focused gate passed (4/4); a_refused_overwrite_keeps_the_existing_file asserts IO_ERROR and unchanged original bytes, while the_worker_writes_through_the_core_… (2) focused gate passed (4/4); a_missing_directory_is_refused_with_the_stable_code asserts RESOURCE_MISSING (3) worker_service dispatch calls crate::io::save_service::save; core/src/lib.rs re-exports io::save_service as yampdf::save_service; focused gate passed (4/4) (4) full core gate passed (exit 0; 100 passed, 0 failed), including existing parity specs and all 4 worker_save_spec tests — Verified S1 diff adds only the worker save operation and focused specs; no new dependency, job contract change, existing operation protocol version change, public binding signature change, or registry publication.

### S2 — The TypeScript and Python bindings use the core's save
- **Status**: done
- **Files**: `bindings/ts/test/contract.test.ts`, `bindings/python/tests/test_contract.py`
- **Gate**: type
- **Decisions**: The bindings keep their public `save(pdf, path, opts)` signature and their stable diagnostic codes: only the implementation moves, so a caller sees no change. The TypeScript and Python bindings call the worker (the transport they already use for every other operation); the worker is spawned per call, so no server is introduced. Their own existence check and rename disappear: the core's exclusive create is the only decision about the target. SOURCE FILES: `bindings/ts/src/index.ts` and `bindings/python/src/yampdf/client.py` (the `save` functions) plus their contract tests. The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `bindings/ts/src/index.ts` is read as `src/index.ts` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`bun run test:worker` exits 0 and the TypeScript binding's `save` no longer contains its own existence check: the write happens in the core through the worker"
  - "`bun run test:worker` exits 0 and the Python binding's `save` no longer contains its own existence check: the write happens in the core through the worker"
  - "`bun run test:worker` exits 0 and a binding that is asked to save over an existing file without `overwrite` gets the same stable IO_ERROR diagnostic the core's save produces, with the existing file untouched"
  - "`bun run test:worker` exits 0 and the bindings' `save` keeps its public signature: the same call, the same return value (the resolved absolute path)"
- shipped-in: `20ef1aa16f30`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 20ef1aa16f30, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 4/4: (1) bun run test:worker exited 0 (TS 23 pass, Python 17 tests OK, PHP green); TS save calls callWorker with operation save, resolved path, and base64 PDF; dispatch… (2) bun run test:worker exited 0; Python save calls _run with operation save, Path.resolve path, and base64 PDF; no exists/rename branch remains" (3) bun run test:worker exited 0; TS/Python contract tests exercise refused existing targets and assert IO_ERROR; Rust worker_save_spec verifies unchanged existing… (4) bun run test:worker exited 0; TS signature remains save(pdf,path,opts) and resolves path; Python remains save(pdf,path,*,overwrite) and resolves path, both ret… — Verified S2 delivery 20ef1aa16f30 and worker parity gate: TS 23/23, Python 17/17, PHP green; worker save refuses overwrite with IO_ERROR and leaves original bytes. Public signatures and resolved-path returns are preserved; no new dependency, job-contract change, existing-operation protocol-version change, or publication.

### S3 — The PHP binding and the preview use the core's save
- **Status**: done
- **Files**: `bindings/php/tests/contract.php`, `tools/scripts/preview/preview.spec.ts`
- **Gate**: type
- **Decisions**: The PHP binding and the preview use the same transport they already use for every other operation (the worker), so the core's save is the only implementation of the guarantee in the whole project. The preview is a dev tool: it never ships, and its save endpoint keeps answering with the resolved path. The PHP binding resolves the path it hands over, because the worker runs in the PACKAGE root and not in the caller's directory: `realpath` cannot be the resolver (it answers false for a file that does not exist, and the file not existing is the whole point of a save), so the DIRECTORY is resolved and the file name is appended to it. SOURCE FILES: `bindings/php/src/functions.php` (the save function and the `absolutePath` helper) and `tools/scripts/preview/preview.script.ts` (its save implementation) plus the PHP contract test. The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `bindings/php/src/functions.php` is read as `src/functions.php` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`bun run test:worker` exits 0 and the PHP binding's save no longer contains its own existence check: the write happens in the core through the worker"
  - "`bun run test:worker` exits 0 and the preview's save no longer contains its own existence check: the write happens in the core through the worker"
  - "`bun run test:worker` exits 0 and a binding asked to save over an existing file without `overwrite` gets the same stable IO_ERROR diagnostic the core's save produces, with the existing file untouched"
  - "`bun run test:worker` exits 0 and the preview's own save endpoint keeps its behaviour: the same resolved path is returned to the caller"
  - "`bun run test:worker` exits 0 and the PHP binding's save hands the worker an ABSOLUTE path: a relative path lands in the caller's own directory, not in the package root where the worker runs"
- shipped-in: `1dc33fea26e7`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 1dc33fea26e7, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 5/5: (1) bun run test:worker exited 0 (TS 23 pass, Python 17 tests OK, PHP all checks green); PHP save sends operation=save through Client::call with base64 bytes and r… (2) bun run test:worker exited 0; preview imports coreSave from the TS binding and /api/save invokes it; preview implementation has no exists/rename save path (3) bun run test:worker exited 0; PHP contract checks overwrite refusal; worker_save_spec confirms IO_ERROR and unchanged original bytes (4) bun run test:worker exited 0; endpoint returns {path: saved}, where coreSave returns worker's resolved path; preview contract reads returned path and verifies … (5) bun run test:worker exited 0; PHP contract changes to caller directory, saves relative.pdf, then checks file exists there and returned path is absolute — Verified S3 delivery in the proposal's committed tree (including the earlier preview worker-transport change) and worker parity gate: TS 23/23, Python 17/17, PHP all checks green. PHP resolves relative paths against caller cwd; preview delegates save to the TS binding and returns its resolved path. No new dependency or public signature change.

### S4 — The save never leaves a partial file, and the publish is atomic on every filesystem
- **Status**: done
- **Files**: `core/tests/save_spec.rs`
- **Gate**: type
- **Decisions**: The core's save publishes the staged file with `renameat2(RENAME_NOREPLACE)` (Linux x64, a raw syscall like the engine's), falling back to an exclusive hard link and finally to an exclusive create. Every primitive decides the existence of the target in ONE filesystem step, so the no-overwrite guarantee stays ATOMIC. The kernel does the exclusive lookup itself, so the rename works on every filesystem that can rename, and it needs no extra space: a save onto a full filesystem still lands. The exclusive create is the only primitive that writes INTO the target, so it is the only place a truncated file can appear; it now removes what it created when the write fails, and a spec proves it by making the write fail under a file-size limit (the child process runs under `ulimit -f`, with SIGXFSZ ignored so the limit surfaces as an error instead of killing the process). SOURCE FILES: `core/src/io/save_service.rs` (the publish primitives and the unit specs). The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/io/save_service.rs` is read as `src/io/save_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --lib save_service -- --test-threads=1` exits 0 and the spec proves a write that FAILS leaves no file behind: the target the failed save created is removed, so a failed save never leaves a truncated PDF"
  - "`cd core && cargo test --release --lib save_service -- --test-threads=1` exits 0 and the spec proves the exclusive publish refuses an existing target without touching it: the bytes that were there stay there"
  - "`cd core && cargo test --release --test save_spec -- --test-threads=1` exits 0 and the spec proves the published file holds the WHOLE document and that the staging leaves nothing behind in the caller's directory"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the existing save and worker specs keep passing)"
- shipped-in: `1dc33fea26e7`
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T11:43:53.965Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-d49a1657-S4/atomic-save"}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 1dc33fea26e7, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 4/4: (1) command exited 0; 3/3 save_service tests passed, including child-process file-size-limit failure and absent target assertion (2) command exited 0; 3/3 save_service tests passed, including exclusive rename and hard-link refusal checks with unchanged bytes (3) command exited 0; save_spec passed 5/5, including whole payload length and no staging leftovers (4) command exited 0; complete core suite passed 100/100, including save_spec and worker_save_spec — Verified S4 delivery 1dc33fea26e7. Focused save_service 3/3, save_spec 5/5, and full core suite 100/100 all passed. Exclusive publish refuses existing targets without altering bytes; failed write cleanup and whole-document staging assertions pass. Diff is scoped to save service/tests and proposal; no registry publication, job contract change, existing worker protocol version change, new core dependency, or public binding signature change.

## acceptance

- `cd core && cargo test --release --test worker_save_spec -- --test-threads=1` exits 0 and the spec proves the worker writes the bytes through the core's atomic save: a refused overwrite answers IO_ERROR and the existing file keeps its bytes
- `cd core && cargo test --release --test worker_save_spec -- --test-threads=1` proves the worker refuses a path whose directory does not exist with RESOURCE_MISSING, the same stable code the core's save uses
- `cd core && cargo test --release --test worker_save_spec -- --test-threads=1` proves the worker's save is the CORE's save and not a second implementation: the bytes land through `yampdf::save_service::save`, so the atomic-create guarantee is the core's
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the existing worker parity specs keep passing)
- `bun run test:worker` exits 0 and the TypeScript binding's `save` no longer contains its own existence check: the write happens in the core through the worker
- `bun run test:worker` exits 0 and the Python binding's `save` no longer contains its own existence check: the write happens in the core through the worker
- `bun run test:worker` exits 0 and a binding that is asked to save over an existing file without `overwrite` gets the same stable IO_ERROR diagnostic the core's save produces, with the existing file untouched
- `bun run test:worker` exits 0 and the bindings' `save` keeps its public signature: the same call, the same return value (the resolved absolute path)
- `bun run test:worker` exits 0 and the PHP binding's save no longer contains its own existence check: the write happens in the core through the worker
- `bun run test:worker` exits 0 and the preview's save no longer contains its own existence check: the write happens in the core through the worker
- `bun run test:worker` exits 0 and a binding asked to save over an existing file without `overwrite` gets the same stable IO_ERROR diagnostic the core's save produces, with the existing file untouched
- `bun run test:worker` exits 0 and the preview's own save endpoint keeps its behaviour: the same resolved path is returned to the caller
- `bun run test:worker` exits 0 and the PHP binding's save hands the worker an ABSOLUTE path: a relative path lands in the caller's own directory, not in the package root where the worker runs
- `cd core && cargo test --release --lib save_service -- --test-threads=1` exits 0 and the spec proves a write that FAILS leaves no file behind: the target the failed save created is removed, so a failed save never leaves a truncated PDF
- `cd core && cargo test --release --lib save_service -- --test-threads=1` exits 0 and the spec proves the exclusive publish refuses an existing target without touching it: the bytes that were there stay there
- `cd core && cargo test --release --test save_spec -- --test-threads=1` exits 0 and the spec proves the published file holds the WHOLE document and that the staging leaves nothing behind in the caller's directory
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the existing save and worker specs keep passing)
