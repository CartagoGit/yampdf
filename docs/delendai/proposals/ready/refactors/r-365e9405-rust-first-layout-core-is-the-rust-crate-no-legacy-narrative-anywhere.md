---
id: r-365e9405
title: "Rust-first layout: core/ is the Rust crate, no legacy narrative anywhere"
kind: refactor
status: ready
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T17:50:08.175Z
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
- **Status**: pending
- **Files**: `bindings/ts/test/native.contract.test.ts`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/preview/native.helper.ts`, `tools/scripts/rust/build.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `tools/scripts/rust/worker-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/validate/validate.script.ts`, `.github/workflows/validate.yml`, `package.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with the crate at core/ (rust-core/ no longer exists; core/Cargo.toml present, core/contract/job.schema.json kept); bindings, tools, CI and packaging reference core/target/release artifacts; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS/Python/PHP against the native worker)"

### S2 — Product docs read Rust-from-scratch: no provisional/port/retirement narrative
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `README.md`, `core/README.md`, `docs/packaging.md`, `docs/quality.md`, `docs/engine-management.md`, `docs/planning/PLAN.md`, `docs/planning/ROADMAP.md`, `docs/planning/04-integrations.md`, `docs/planning/06-quality-ci.md`, `docs/planning/07-preview.md`, `docs/planning/AGENT-PROMPT.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0; grep -rn 'rust-core' across README.md, core/, docs/ (excluding planning/*-RESULTS.md measurement archives), bindings/, tools/, .github/ returns nothing; product docs and code comments contain no 'provisional TS', 'TS oracle', 'retired' port narrative — README presents ONE Rust core with thin per-language adapters as the original design"

## acceptance

- `bun run validate` exits 0 and `bunx tsc --noEmit` exits 0 with the crate at core/ (rust-core/ no longer exists; core/Cargo.toml present, core/contract/job.schema.json kept); bindings, tools, CI and packaging reference core/target/release artifacts; `bun tools/scripts/rust/worker-parity.script.ts` exits 0 (TS/Python/PHP against the native worker)
- `bun run validate` exits 0; grep -rn 'rust-core' across README.md, core/, docs/ (excluding planning/*-RESULTS.md measurement archives), bindings/, tools/, .github/ returns nothing; product docs and code comments contain no 'provisional TS', 'TS oracle', 'retired' port narrative — README presents ONE Rust core with thin per-language adapters as the original design
