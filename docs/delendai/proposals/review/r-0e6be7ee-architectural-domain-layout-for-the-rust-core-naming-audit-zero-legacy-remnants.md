---
id: r-0e6be7ee
title: "Architectural domain layout for the Rust core + naming audit + zero legacy remnants"
kind: refactor
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T20:23:46.216Z
last-transition-id: 7fcb9d42-a4e6-4742-bb33-612a6b6e2800
last-correlation-id: 7fcb9d42-a4e6-4742-bb33-612a6b6e2800
last-transition-from: in-progress
last-transition-at: 2026-12-03T22:01:09.776Z
shipped-in:
  - "74af92e2f003fbbbd8afd221f6ec72c4395489cd"
  - "a3d3fdda5dd717248db6925bb5fa002ea757378c"
---

# r-0e6be7ee — Architectural domain layout for the Rust core + naming audit + zero legacy remnants

## goal

Repository structured as a Rust project designed from scratch: core/src grouped by architectural domain folders (contract/, engine/, render/, pdf/, io/, styles/, transport/, abi/) with idiomatic mod.rs barrels and root re-exports keeping public paths stable; every Rust file {name}_{type}.rs audited by the gate (points are illegal in Rust module names — policy §3.1); no legacy remnants (PROVISIONAL wording, tracked __pycache__).

## why

Owner: 'podrias estructurar mejor las carpetas para que cada tipo de archivo este en su carpeta de forma estructurada y arquitectonicamente correcta... revisa que este como lo hubieras hecho si hubieras empezado el proyecto desde 0 sin rastros de lo que hiciste mal'. Flat core/src (13 files) is not idiomatic Rust architecture; PROVISIONAL wording and tracked .pyc are leftovers. Rust naming: points are illegal in module names (compiler constraint), so {name}_{type}.rs per policy §3.1 is the correct pertinent format — now gate-audited.

## non-goals

- No contract changes (v0)
- No registry publication
- No macOS/Windows claims
- No behavior changes — pure structural refactor with identical public API paths

## slices

- global_gate: none

### S1 — Domain-folder layout for core/src + Rust naming audit in the gate
- **Status**: done
- **Files**: `core/Cargo.toml`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`
- **Gate**: type
- **Decisions**: Delivered (src/ paths omitted per 0.4.4 bug): core/src reorganized into 8 domain folders (contract/engine/render/pdf/io/styles/transport/abi) each with mod.rs barrel; bins moved to bin/yampdf_worker/main.rs + bin/yampdf_engine/main.rs with explicit Cargo.toml paths; lib.rs re-exports keep all public paths stable (harnesses unchanged). checkRustNaming gate audits {name}_{type}.rs + 8 domains. Commits f7e904c + amend. Gates: cargo build 0, cargo test 27, worker-parity TS15/Py10/PHP, fixtures 7/7, parity/planner/pdf PASS, preview 57/57, validate 0, tsc 0.
- acceptance:
  - "`cargo build --release` and `cargo test --release -- --test-threads=1` in core/ exit 0 with core/src grouped into domain folders (contract/, engine/, render/, pdf/, io/, styles/, transport/, abi/), each with mod.rs; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS15/Py10/PHP) proving public API unchanged; `bun run validate` exits 0 including a Rust naming audit that every core/src/**/*.rs file is {name}_{type}.rs or lib.rs/main.rs/mod.rs"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 2c99f7d13a8e7c4683e47ebcbdd7da146226b821 (round-2 refresh on the re-delivered tree; round-1 verdict at 74af92e2f003 kept as history; S1 diff 74af92e2..HEAD on core/src+Cargo.toml EMPTY; full evidence ledger s1-r2-refresh-claude-opus-4.5.md, merge 0d5f5b252ae2b906d90470e6a3d7efceb5a033e7), validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in review worktree claude-opus-4.5-batch-all-g4 (HEAD 74af92e): cargo build --release exit 0; cargo test --release --test-threads=1 exit 0, 27/27 (1…
- shipped-in: `5860da4c6175`

### S2 — Zero legacy remnants: PROVISIONAL wording, tracked bytecode, README layout
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `core/README.md`, `bindings/ts/package.json`, `bindings/ts/README.md`, `bindings/python/pyproject.toml`, `bindings/php/composer.json`, `.gitignore`, `docs/engine-management.md`
- **Gate**: lint
- **Decisions**: PROVISIONAL wording removed from bindings metadata/index/pyproject/composer/job.schema.json/build-package README/docs/packaging/bindings README (honest 'pre-alpha, contract v0'); 4 tracked .pyc removed from index + .gitignore bytecode exclusion; checkNoBytecode gate audits git ls-files + wording surfaces; core/README documents domain layout + Rust naming constraint. Commit 5bb10a8+amend. Gates: validate PASS, preview 57/57.
- acceptance:
  - "`bun run validate` exits 0; grep -rn 'PROVISIONAL' across bindings/ core/ contract returns nothing (honest 'pre-alpha, contract v0' wording kept); git ls-files contains no __pycache__/.pyc and .gitignore excludes them; core/README.md documents the domain layout; `bun test tools/scripts/preview/ --timeout 60000` 57+ green"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: glm-4.6
- review-log: requested_changes by claude-opus-4.5 — Acceptance item 2 fails empirically: acceptance requires grep -rn 'PROVISIONAL' across bindings/ core/ contract to return nothing, but grep -rn PROVISIONAL bindings/ core/ (run in review worktree claude-opus-4.5-batch-all-g4 at 74af92e AND at delivery merge 8dbeadda) returns bindings/ts/README.md:1 '# YamPdf TS/JS binding (PROVISIONAL v0 — pre-alpha)'. The remnant is part of the delivery itself (line introduced in 2fc7065, file last touched bd154e6 — not superseded by later work). checkNoBytecode audits only 8 listed surfaces and misses bindings/ts/README.md, so validate PASS does not cover the acceptance sweep. Also related to the zero-legacy-remnants goal (outside the acceptance grep scope, fix or explicitly scope out): docs/engine-management.md:1 '(roadmap S7 — phase 1, PROVISIONAL)'. To approve: reword bindings/ts/README.md title to honest 'pre-alpha, contract v0' (no PROVISIONAL), ideally extend the gate wording audit to sweep bindings/ recursively so the acceptance grep and the gate agree, and rerun grep -rn PROVISIONAL bindings/ core/ returning empty. Everything else verified green: bun run validate exit 0 PASS (bytecode + wording ok lines), git ls-files bytecode grep empty, .gitignore has __pycache__/ and *.pyc, core/README.md documents 8-domain layout + points-illegal naming constraint, bun test tools/scripts/preview/ --timeout 60000 = 57 pass 0 fail, bunx tsc --noEmit exit 0, cargo build 0, cargo test 27/27 exit 0 (rerun after load flake), worker-parity 0 (TS15/Py10/PHP), fixtures 7/7, parity/planner/pdf PASS.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: Reviewer finding fixed at 5860da4c: ts/README + engine-management reworded; wording gate now recursive sweep (self-excluded). grep PROVISIONAL product surfaces EMPTY; validate PASS; preview 57/57
- review-log: approved by glm-4.6 — verified at a3d3fdda5dd7, validate exit 0 and tests 57/57 claimed, no recorded run cited; acceptance 1/1: (1) Re-verified by glm-4.6 in worktree glm-4.6-batch-all @ a3d3fdd: bun run validate exit 0 PASS with ok lines 'no tracked bytecode', 'no legacy PROVISIONAL wordin… — Fresh round-3 reviewer (glm-4.6), distinct from implementer qwen-4-max and round-1/2 reviewer claude-opus-4.5 (x00056). Re-verified all claims independently in worktree glm-4.6-batch-all @ a3d3fdd; full empirical record committed at docs/delendai/proposal-ledger/r-0e6be7ee/s2-r3-approval-glm-4.6.md (commit 1d68be8). Preview run 1 cold-flaked 55/2 during ensureNative cargo build (same pattern as rounds 1-2); build completed exit 0; warm run 57/57 exit 0. Negative proof: planted bindings/ts/TEMP-CHECK.md → validate --only=bytecode FAIL naming it (exit 1); deleted → PASS exit 0; tree clean.
- shipped-in: `5860da4c6175`

## acceptance

- `cargo build --release` and `cargo test --release -- --test-threads=1` in core/ exit 0 with core/src grouped into domain folders (contract/, engine/, render/, pdf/, io/, styles/, transport/, abi/), each with mod.rs; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS15/Py10/PHP) proving public API unchanged; `bun run validate` exits 0 including a Rust naming audit that every core/src/**/*.rs file is {name}_{type}.rs or lib.rs/main.rs/mod.rs
- `bun run validate` exits 0; grep -rn 'PROVISIONAL' across bindings/ core/ contract returns nothing (honest 'pre-alpha, contract v0' wording kept); git ls-files contains no __pycache__/.pyc and .gitignore excludes them; core/README.md documents the domain layout; `bun test tools/scripts/preview/ --timeout 60000` 57+ green
