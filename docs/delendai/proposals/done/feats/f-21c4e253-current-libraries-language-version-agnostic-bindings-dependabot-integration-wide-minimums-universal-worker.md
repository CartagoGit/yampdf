---
id: f-21c4e253
title: "Current libraries + language/version-agnostic bindings (dependabot integration, wide minimums, universal worker)"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T18:19:30.098Z
shipped-in:
  - "df0f4e70574da502ef06c90580174f242e422a36"
  - "5dc4a9e06380bcefcbece7090d70c04562ec2b09"
---

# f-21c4e253 — Current libraries + language/version-agnostic bindings (dependabot integration, wide minimums, universal worker)

## goal

Libraries current and the project usable from ANY language version: integrate the dependabot cargo bumps (lopdf 0.42, zip 9) at the new core/ path, update bun deps, add dependabot config for the new layout, widen and TEST binding minimums (Python >=3.8, PHP >=7.4, Node LTS via the universal worker), document the version-agnostic architecture.

## why

Owner: 'hay ramas perdidas de dependabot que tambien habra que actualizar... queremos que las librerias esten actualizadas y que este proyecto sea agnostico para que cualquiera pueda usarlo independientemente de la version que tenga de su lenguaje de programacion'. Two open dependabot PRs (#7 lopdf 0.34->0.42, #8 zip 2->9) target the old /rust-core path and must be integrated at core/; bindings must run on old and new language versions alike via the native worker (framed JSON protocol, no FFI requirement).

## non-goals

- No registry publication
- No contract changes (v0)
- No macOS/Windows native claims
- No engine version change (pin stays 158.0.8127.107)

## slices

- global_gate: none

### S1 — Cargo deps current: lopdf 0.42 + zip 9 at core/, API migrations, parity gates green
- **Status**: done
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`
- **Gate**: type
- **Decisions**: Delivered: core/Cargo.toml lopdf 0.42 + zip 9; zip-9 migration in core/src/engine_manager_service.rs (entry.name() Result, invalid UTF-8 -> SECURITY_POLICY); unused import removed in planner_service.rs. Commit 09f5f31. Gates: cargo build 0, cargo test 27 pass, pdf-parity PASS(5), fixtures 7/7, engine-parity PASS. Dependabot PRs 7/8 (rust-core) and 9/10 (core duplicates) closed as superseded; remote branches deleted; .github/dependabot.yml now watches /core.
- acceptance:
  - "`cargo build --release` and `cargo test --release -- --test-threads=1` in core/ exit 0 with lopdf 0.42 and zip 9 (API migrations applied); `bun tools/scripts/rust/pdf-parity.script.ts` and `bun tools/scripts/rust/fixtures.script.ts` exit 0 (qpdf-judged geometry unchanged); dependabot PRs #7/#8 closed as superseded and their remote branches deleted"
- shipped-in: `0cb53b9391ee`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at df0f4e70574d, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 1/1: (1) re-run in review worktree: Cargo.toml lopdf 0.42 + zip 9 confirmed; cargo build --release exit 0; cargo test --release --test-threads=1 exit 0, 27 passed 0 fai…

### S2 — Bun deps current: pdfjs-dist, prettier, typescript pins updated; preview + typecheck green
- **Status**: done
- **Files**: `package.json`, `bun.lock`, `tools/scripts/preview/ui/pdfview.ui.ts`
- **Gate**: type
- **Decisions**: Delivered: pdfjs-dist 6.5.438, prettier 3.10.2, typescript 5.9.3, @types/bun latest (package.json+bun.lock). pdf.js v6 needs explicit resource URLs: preview serves /pdfjs/{standard_fonts,cmaps,iccs,wasm}/ same-origin from node_modules (pdfview.ui.ts PDFJS_RESOURCES). v6 display intent hangs in hidden tabs (rAF never fires) — render uses intent:'print' (microtasks, identical pixels); proven by isolated probe vis=hidden RENDER-OK 594x841 with rich unicode+CJK PDF. Commit d8c3cfe. Gates: tsc 0, preview 57/57 (736 expects), validate 0.
- acceptance:
  - "`bun install` resolves updated pins; `bunx tsc --noEmit` exits 0; `bun test tools/scripts/preview/ --timeout 60000` 57+ green with the updated pdfjs-dist/prettier; `bun run validate` exits 0"
- shipped-in: `0cb53b9391ee`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at df0f4e70574d, validate exit 0 and tests 57/57 claimed, no recorded run cited; acceptance 1/1: (1) re-run in review worktree: bun install exit 0 resolving pdfjs-dist 6.5.438 + prettier 3.10.2; typescript resolved 5.9.3 (bunx tsc --version), bunx tsc --noEmit…

### S3 — Dependabot config for the Rust-first layout (core/, npm, pip, composer, actions)
- **Status**: done
- **Files**: `new:.github/dependabot.yml`, `tools/scripts/validate/validate.script.ts`
- **Gate**: lint
- **Decisions**: Delivered: new .github/dependabot.yml (cargo /core, npm / + /bindings/ts, pip /bindings/python, composer /bindings/php, github-actions /; weekly). validate gate checkDependabot audits version 2 + each ecosystem/directory block. Commit 1e720a3. Gate: validate PASS.
- acceptance:
  - "`bun run validate` exits 0 with .github/dependabot.yml present covering cargo (directory /core), npm (root + bindings/ts), pip (bindings/python), composer (bindings/php), github-actions; the validate gate parses the YAML and asserts the /core cargo directory"
- shipped-in: `0cb53b9391ee`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at df0f4e70574d, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) re-run in review worktree: bun run validate exit 0, output includes 'ok dependabot watches core/ (cargo) + npm/pip/composer/actions' and 'validate: PASS' (8 va…

### S4 — Language/version agnosticism: wide tested minimums + universal worker proof
- **Status**: done
- **Files**: `bindings/python/pyproject.toml`, `bindings/php/composer.json`, `docs/planning/support-matrix.json`, `docs/planning/04-integrations.md`, `bindings/README.md`, `new:tools/scripts/bindings/node-smoke.script.mjs`
- **Gate**: type
- **Decisions**: Delivered: Python >=3.8 (pyproject), PHP >=7.4 (composer + YamPdfException without readonly/promotion + tests substr instead of str_starts_with); new tools/scripts/bindings/node-smoke.script.mjs (plain Node 24, zero deps, render+inspect+stable errors via native worker; necessity header audited by validate .mjs exception); support-matrix.json runtimeVersions policy + 4 verifiedCombinations with evidence; 04-integrations agnostic-by-construction section; bindings/README minimums. Commit 89f659b. Gates: node smoke ALL PASS, Python 10 OK, PHP ALL PASS, worker-parity PASS, TS 15/15, validate 0, tsc 0.
- acceptance:
  - "bindings/python/pyproject.toml requires-python >=3.8 and bindings/php/composer.json php >=7.4 with code compatible (no 3.9+/8.0+ syntax); `python3 bindings/python/tests/test_contract.py` exits 0; PHP suite green via toolbox; `node tools/scripts/bindings/node-smoke.script.mjs` renders a real PDF through the native worker using only node:child_process (no bun, no deps) proving version-agnostic transport; support-matrix.json + docs updated with tested minimums"
- shipped-in: `0cb53b9391ee`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at df0f4e70574d, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 1/1: (1) re-run in review worktree: pyproject requires-python '>=3.8', composer php '>=7.4'; YamPdfException has plain typed props + explicit constructor (no readonly/p…

### S5 — Resolve caller-relative document paths and retain trusted SDK package discovery
- **Status**: done
- **Files**: `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`
- **Gate**: type
- **Decisions**: Use the caller directory for PDF inputs and render source files across TypeScript, Python and PHP. Keep each binding’s trusted source/package home independent of CWD and reuse the operator’s explicit home and renderer settings. Relative baseDir resolves from the caller without field rewriting. Leave signature paths, approved renderer policy and public signatures unchanged.
- acceptance:
  - "`bun run test:worker` proves actual caller-relative PDF merge, split, inspect, compose and file-backed render, renderBatch and repeat across TypeScript, Python and toolbox PHP; absolute paths, byte operations and existing signatures retain their behavior."
  - "`bun run test:worker` proves a separate caller directory can render relative HTML and SCSS with the managed checkout engine and explicit relative baseDir. Worker discovery remains independent of caller CWD, and explicit engine and home selections are preserved."
  - "`bun run typecheck` and `bun run validate` exit zero. The archive consumer replay covers all three SDKs with the bundled Sass and separately provisioned managed engine."
- ledger: {"activeMs":26988,"agent":"gpt-6.2-sol","at":"2026-12-11T16:42:49.988Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-21c4e253-S5/resolve-pdf-inputs-from-sdk-caller","wallMs":26988}
- shipped-in: `2d0061b10624`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 5dc4a9e06380, validate exit 0 and tests 112/112 claimed, no recorded run cited; acceptance 3/3: (1) worker parity passed with TS 57, Python 30, PHP green and no orphan engines; TS contract passed 25/25 including caller-relative paths, mergeBytes and merge/spl… (2) The worker parity run completed against the managed native worker and toolbox; it reported no orphan engines and the TS contract suite included caller-CWD-rela… (3) bun run typecheck and bun run validate passed; worker parity replay covered TS/Python/PHP plus the managed worker/toolbox archive path. — Verified caller-relative worker behavior across TS, Python and PHP, plus the TS contract suite and repository gates.
- review-attribution: gpt-6.2-sol from commit 5dc4a9e06380 names refs/heads/wip/implement/gpt-6.2-sol/f-21c4e253-S5/resolve-pdf-inputs-from-sdk-caller (5dc4a9e06380bcefcbece7090d70c04562ec2b09), opened by mai-code-2

## acceptance

- `cargo build --release` and `cargo test --release -- --test-threads=1` in core/ exit 0 with lopdf 0.42 and zip 9 (API migrations applied); `bun tools/scripts/rust/pdf-parity.script.ts` and `bun tools/scripts/rust/fixtures.script.ts` exit 0 (qpdf-judged geometry unchanged); dependabot PRs #7/#8 closed as superseded and their remote branches deleted
- `bun install` resolves updated pins; `bunx tsc --noEmit` exits 0; `bun test tools/scripts/preview/ --timeout 60000` 57+ green with the updated pdfjs-dist/prettier; `bun run validate` exits 0
- `bun run validate` exits 0 with .github/dependabot.yml present covering cargo (directory /core), npm (root + bindings/ts), pip (bindings/python), composer (bindings/php), github-actions; the validate gate parses the YAML and asserts the /core cargo directory
- bindings/python/pyproject.toml requires-python >=3.8 and bindings/php/composer.json php >=7.4 with code compatible (no 3.9+/8.0+ syntax); `python3 bindings/python/tests/test_contract.py` exits 0; PHP suite green via toolbox; `node tools/scripts/bindings/node-smoke.script.mjs` renders a real PDF through the native worker using only node:child_process (no bun, no deps) proving version-agnostic transport; support-matrix.json + docs updated with tested minimums
- `bun run test:worker` proves actual caller-relative PDF merge, split, inspect, compose and file-backed render, renderBatch and repeat across TypeScript, Python and toolbox PHP; absolute paths, byte operations and existing signatures retain their behavior.
- `bun run test:worker` proves a separate caller directory can render relative HTML and SCSS with the managed checkout engine and explicit relative baseDir. Worker discovery remains independent of caller CWD, and explicit engine and home selections are preserved.
- `bun run typecheck` and `bun run validate` exit zero. The archive consumer replay covers all three SDKs with the bundled Sass and separately provisioned managed engine.
