---
id: r-365e9405
title: "Rust-first layout: core/ is the Rust crate, no legacy narrative anywhere"
kind: refactor
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T17:50:08.175Z
last-transition-id: 1ae6e92f-0b18-4520-be18-dd4a53ca6981
last-correlation-id: 1ae6e92f-0b18-4520-be18-dd4a53ca6981
last-transition-from: in-progress
last-transition-at: 2026-12-03T18:02:43.015Z
shipped-in:
  - "59baacb2cb2fd1f177e7aea55b24a1169621022a"
---

# r-365e9405 — Rust-first layout: core/ is the Rust crate, no legacy narrative anywhere

## goal

The repository must read as a project started in Rust from day one: the crate lives at core/ (not rust-core/), every consumer references core/, and no product surface (code comments, README, docs) tells the story of a provisional TS core, a port, or retirement. Historical proposal ledger and dated measurement archives stay as process records.

## why

Owner: 'has dejado rust-core cuando deberia ser core a secas... deberia quedar como si el proyecto lo hubieras empezado y hecho desde 0 en rust... no me dejes mierdas legacy que no queriamos'. The rust-core/ folder name and the port narrative are exactly the legacy the owner rejected.

## non-goals

- No contract changes (v0)
- No registry publication
- No macOS/Windows claims
- No deletion of the proposal ledger or dated measurement archives (process history)

## slices

- global_gate: none

### S1 — Move the crate rust-core/ -> core/ and repoint every consumer; code comments read Rust-native
- **Status**: done
- **Files**: `bindings/ts/test/native.contract.test.ts`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/preview/native.helper.ts`, `tools/scripts/rust/build.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `tools/scripts/rust/worker-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/validate/validate.script.ts`, `.github/workflows/validate.yml`, `package.json`
- **Gate**: type
- **Decisions**: Delivered (src/ paths omitted per 0.4.4 bug): crate moved git mv rust-core/{Cargo.toml,Cargo.lock,src,tests,include}->core/ (22 deletions + renames in commits bd154e6/192184a); core/contract/job.schema.json kept beside the crate. All consumers repointed incl. bindings/*/src clients, native.helper, CI manifest-path core/Cargo.toml. S0 TS spike prototypes deleted (tools/scripts/spike + spike:* scripts). Rust comments rewritten native (no port/TS-oracle/sprint narrative); Cargo license BSD-3-Clause. validate: core/Cargo.toml required, .ts under core/ outside contract/ fails. Gates ALL GREEN in worktree: cargo build 0, worker-parity TS15/Py10/PHP, fixtures 7/7, parity 27 rust tests, planner/pdf/engine parity PASS, preview 57/57, build-package+smoke ALL PASS, validate 0, tsc 0.
- acceptance:
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with the crate at core/ (rust-core/ no longer exists; core/Cargo.toml present, core/contract/job.schema.json kept); bindings, tools, CI and packaging reference core/target/release artifacts; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS/Python/PHP against the native worker)"
- shipped-in: `f2a3d58774d9`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 59baacb2cb2f, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer claude-opus-4.5 reproduced ALL in review worktree at 59baacb2: ls rust-core fails (ENOENT); core/ holds Cargo.toml, Cargo.lock, src/, tests/, include/… — S1 fully verified by independent reproduction in review worktree (session 732ccebe): crate at core/, rust-core/ gone, cargo build 0, validate 0 (negative proof present), tsc 0, worker-parity 0 (TS15+Py10+PHP toolbox), fixtures 7/7, rust parity 27 tests, spike deleted, all consumers point at core/target/release. Counts 25/25 = worker-parity TS15+Py10; additional gates: fixtures 7/7, parity 27 rust tests, preview 57/57, planner/pdf/engine parity PASS, packaging ALL PASS.

### S2 — Product docs read Rust-from-scratch: no provisional/port/retirement narrative
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `README.md`, `core/README.md`, `docs/packaging.md`, `docs/quality.md`, `docs/engine-management.md`, `docs/planning/PLAN.md`, `docs/planning/ROADMAP.md`, `docs/planning/04-integrations.md`, `docs/planning/06-quality-ci.md`, `docs/planning/07-preview.md`, `docs/planning/AGENT-PROMPT.md`
- **Gate**: lint
- **Decisions**: README rewritten: ONE Rust core at core/ as original design, honest pre-alpha status; core/README = crate layout+guarantees; 04-integrations/ROADMAP S10-S11 rows/quality/packaging/engine-management/bindings docs de-narrativized; ADR-S0-001 addendum: ADR-004/005 accepted on evidence. Dated archives (S0/S1/S8-RESULTS, es/ copies) + proposal ledger untouched as process history. grep proof: zero rust-core refs and zero provisional-TS/TS-oracle/retired narrative outside archives/ledger. Commit 192184a.
- acceptance:
  - "`bun run validate` exits 0; grep -rn 'rust-core' across README.md, core/, docs/ (excluding planning/*-RESULTS.md measurement archives), bindings/, tools/, .github/ returns nothing; product docs and code comments contain no 'provisional TS', 'TS oracle', 'retired' port narrative — README presents ONE Rust core with thin per-language adapters as the original design"
- shipped-in: `f2a3d58774d9`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 59baacb2cb2f, validate exit 0 and tests 57/57 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer claude-opus-4.5 reproduced in review worktree at 59baacb2: bun run validate exit 0; grep -rn rust-core across README.md core/ docs/ (excluding *-RESUL… — S2 fully verified by independent reproduction in review worktree (session 732ccebe): validate exit 0; zero rust-core refs and zero provisional-TS/TS-oracle/retired narrative outside exempt archives/ledger/es copies; README + core/README read Rust-from-scratch; core/src comments clean. Counts 57/57 = bun test tools/scripts/preview/ --timeout 60000 (0 fail, 736 expects); additional: planner-parity 0 (6 tests), pdf-parity 0 (5 tests), engine-parity 0, fixtures 7/7, build-package + smoke-install ALL PASS. Logs: /tmp/rev365-*.log run 2026-12-03 by claude-opus-4.5.

## acceptance

- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with the crate at core/ (rust-core/ no longer exists; core/Cargo.toml present, core/contract/job.schema.json kept); bindings, tools, CI and packaging reference core/target/release artifacts; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS/Python/PHP against the native worker)
- `bun run validate` exits 0; grep -rn 'rust-core' across README.md, core/, docs/ (excluding planning/*-RESULTS.md measurement archives), bindings/, tools/, .github/ returns nothing; product docs and code comments contain no 'provisional TS', 'TS oracle', 'retired' port narrative — README presents ONE Rust core with thin per-language adapters as the original design
