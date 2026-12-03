---
id: r-107ad390
title: "Repo-wide {name}.{type}.{ext} convention: policy extension + core/bindings rename"
kind: refactor
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T12:06:19.500Z
last-transition-id: d8ab955e-e579-431d-95d1-e34b12bee6e5
last-correlation-id: d8ab955e-e579-431d-95d1-e34b12bee6e5
last-transition-from: ready
last-transition-at: 2026-12-03T12:14:44.749Z
shipped-in:
  - "490dedd1359a9c7d706a7f6c65cfac177483152d"
---

# r-107ad390 — Repo-wide {name}.{type}.{ext} convention: policy extension + core/bindings rename

## goal

Apply the owner's double-extension naming rule ({name}.{type}.{ext}) to ALL repository source files, not only tools/: extend PROJECT-POLICY §3.1, rename core and bindings sources with their kind (service/constant/contract/protocol/helper/script/client), keep every test and gate green.

## why

Owner noticed core files are plain planner.ts/backend.ts while the rule says pepe.service.ts. The rule currently only binds tools/; product sources escaped it. Renaming before the Rust core lands keeps naming homogeneous from the start.

## non-goals

- No behavior changes
- No public API changes (index.ts entrypoints keep their names)
- No registry publication

## slices

- global_gate: none

### S1 — Policy extension: naming rule for all source files incl. Rust/PHP/Python formats
- **Status**: done
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `tools/scripts/validate/validate.script.ts`
- **Gate**: none
- **Decisions**: delivered in create-unit commit 490dedd, landed via merge 3de0121; policy §3.1 repo-wide + gate audit of product sources
- acceptance:
  - "PROJECT-POLICY.md §3.1 states the {name}.{type}.{ext} rule for every source file in the repo, with per-language formats (TS double extension, Rust snake_case + type suffix module, PHP/Python equivalents) and index/spec entrypoint exceptions; `bun run validate` exits 0"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 490dedd1359a, validate exit 0 and tests 114/114 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: validate PASS audits product sources; policy §3.1 repo-wide with per-language formats — independently reproduced; full suite 114/114 clean run (166.9s, 0 fail); tsc --noEmit exit 0; delivery 490dedd landed via merge 3de0121

### S2 — Rename core TS sources to {name}.{type}.ts and update all imports
- **Status**: done
- **Files**: `core/contract/errors.ts`, `new:core/contract/errors.constant.ts`, `core/planner/planner.ts`, `new:core/planner/planner.service.ts`, `core/pdf/backend.ts`, `new:core/pdf/backend.service.ts`, `core/pdf/compose.ts`, `new:core/pdf/compose.service.ts`, `core/io/save.ts`, `new:core/io/save.service.ts`, `core/engine/manager.ts`, `new:core/engine/manager.service.ts`, `core/styles/compiler.ts`, `new:core/styles/compiler.service.ts`, `core/worker/protocol.ts`, `new:core/worker/protocol.contract.ts`, `core/worker/worker.ts`, `new:core/worker/worker.service.ts`, `core/worker/standalone.ts`, `new:core/worker/standalone.script.ts`, `core/paths.ts`, `new:core/paths.helper.ts`, `core/index.ts`, `core/contract/index.ts`
- **Gate**: type
- **Decisions**: delivered in create-unit commit 490dedd, landed via merge 3de0121; renames git mv + import rewrite, 114 core/binding tests green
- acceptance:
  - "`bun test core/` exits 0 after rename: every core source carries its type suffix, all imports updated, core tests green with no behavior change"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 490dedd1359a, validate exit 0 and tests 114/114 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: full suite 114/114 (core included), tsc --noEmit exit 0, no old filenames remain in core/ — independently reproduced; full suite 114/114 clean run (166.9s, 0 fail); tsc 0; structural renames verified (errors.constant, planner.service, backend.service, compose.service, save.service, manager.service, compiler.service, protocol.contract, worker.service, standalone.script, paths.helper); delivery 490dedd via merge 3de0121

### S3 — Rename bindings TS client and update package entrypoints
- **Status**: done
- **Files**: `bindings/ts/src/client.ts`, `new:bindings/ts/src/client.service.ts`, `bindings/ts/src/index.ts`, `bindings/ts/package.json`
- **Gate**: type
- **Decisions**: delivered in create-unit commit 490dedd, landed via merge 3de0121; client.service.ts rename, entrypoints resolve, contract tests green
- acceptance:
  - "`bun test bindings/ts` exits 0 after rename: client carries .service.ts suffix, package entrypoints resolve, contract tests green"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 490dedd1359a, validate exit 0 and tests 114/114 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: bindings/ts contract tests green within full-suite 114/114; client.service.ts present, entrypoints resolve, tsc --noEmit exit 0 — independently reproduced; full suite 114/114 clean run (166.9s, 0 fail) includes all bindings/ts contract tests; entrypoints resolve under tsc 0; delivery 490dedd via merge 3de0121

## acceptance

- PROJECT-POLICY.md §3.1 states the {name}.{type}.{ext} rule for every source file in the repo, with per-language formats (TS double extension, Rust snake_case + type suffix module, PHP/Python equivalents) and index/spec entrypoint exceptions; `bun run validate` exits 0
- `bun test core/` exits 0 after rename: every core source carries its type suffix, all imports updated, core tests green with no behavior change
- `bun test bindings/ts` exits 0 after rename: client carries .service.ts suffix, package entrypoints resolve, contract tests green
