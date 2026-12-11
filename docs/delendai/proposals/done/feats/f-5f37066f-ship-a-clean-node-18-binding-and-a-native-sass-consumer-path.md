---
id: f-5f37066f
title: "Ship a clean Node 18 binding and a native Sass consumer path"
kind: feat
status: done
type: proposal
track: packaging
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:15:13.249Z
---

# f-5f37066f — Ship a clean Node 18 binding and a native Sass consumer path

## goal

Make the TypeScript package consumable from clean Node 18 ESM and CommonJS installs with declarations and package-local native-worker resolution, and make SCSS/Sass compilation work in the slim distribution through a pinned native Dart Sass executable without Bun or Docker at consumer runtime, while the existing one toolbox remains build/development infrastructure only.

## why

The TypeScript package currently points main and exports at raw src/index.ts, so a consumer without a TypeScript/Bun loader cannot import it cleanly. Its worker resolver walks the repository layout and has no built package module artifact contract. The Rust styles service defaults to running bun tools/scripts/toolbox/sass-docker.script.ts, and the slim package documentation explicitly says Sass requires Docker. A consumer-ready distribution therefore must replace both host assumptions with shipped artifacts or fail honestly.

## why this design

- ESM, CommonJS and declarations are build artifacts from one TypeScript source, so format choice does not fork the public API or worker protocol.
- A native Sass decision is more honest than carrying a hidden Docker requirement. The consumer receives a pinned executable and checksum; repository development may still use the one cumulative toolbox.
- Clean external install evidence is the contract. A package that only works from this repository does not become consumer-ready because Bun can execute its source.

## architecture

| Track | Build and runtime contract |
|---|---|
| TypeScript build | One build step emits ESM, CJS and declarations, with conditional `exports` and Node >=18 metadata. |
| Worker resolver | Shared resolver accepts explicit `YAMPDF_WORKER`, then package-local native worker, with repository fallback only during checkout development. |
| Sass resolver | Explicit compiler, then pinned package-local Dart Sass, then development toolbox; no runtime download. |
| Slim TAR | Includes TS artifacts, native worker/C ABI and pinned Sass under stable package-local paths. |
| Integrity and licenses | Checksums and generated third-party inventory record TypeScript output, native worker, Dart Sass version/license/source and no bundled engine. |
| External smoke | Extracts outside the repo, removes Bun/Docker from PATH, then imports/requires and compiles SCSS/Sass on Node 18. |

## non-goals

- Do not publish any npm, PyPI, Packagist or GitHub package in this proposal; registry publication remains owner-gated.
- Do not bundle Chrome-for-Testing or claim a full engine redistribution decision.
- Do not introduce a second Docker toolbox image or any invasive host install.
- Do not broaden the TypeScript binding to browser-native Blob/File PDF operations or make Bun a Node consumer requirement.
- Do not change Sass semantics, neutral style types or the one-core ownership of PDF behavior.

## slices

- global_gate: e2e

### S1 — Build dual ESM/CJS Node 18 artifacts and declarations
- **Status**: done
- **Files**: `bindings/ts/package.json`, `bindings/ts/src/client.service.ts`, `bindings/ts/src/native.client.ts`, `new:bindings/ts/tsconfig.build.json`, `new:tools/scripts/package/build-ts-binding.script.ts`, `new:bindings/ts/test/distribution.test.ts`
- **Gate**: e2e
- **Decisions**: Produce reproducible Node 18 ESM and CommonJS entrypoints with format-specific declarations generated from the same public source. No Bun module is loaded during entrypoint evaluation. Preserve direct FFI exports on Bun and give a stable unsupported capability diagnostic when invoked on Node. Both formats resolve the same approved or package-local worker, with the original development checkout and slim archive routes preserved.
- acceptance:
  - "`bun tools/scripts/package/build-ts-binding.script.ts` exits 0 and emits one loadable ESM entry, one loadable CommonJS entry and declarations for the complete public surface."
  - "`bun test bindings/ts/test/distribution.test.ts --bail` exits 0 and proves Node 18 can statically import and require the same package artifact without Bun globals or a TypeScript loader."
  - "`bun test bindings/ts/test/distribution.test.ts --bail` exits 0 and proves declaration resolution exposes the existing render, renderBatch, repeat, merge, split, inspect, compose and save signatures without a required source migration."
  - "`bunx tsc --noEmit` exits 0."
- ledger: {"activeMs":513679,"agent":"gpt-6.2-sol","at":"2026-12-11T00:18:39.679Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5f37066f-S1/node18-distribution","wallMs":513679}
- shipped-in: `82e32c4c884a`

### S2 — Resolve the native worker from the installed package on Node 18
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `bindings/ts/src/index.ts`, `tools/scripts/bindings/node-smoke.script.mjs`, `new:tools/scripts/package/node18-smoke.script.mjs`
- **Gate**: e2e
- **Decisions**: Worker resolution is explicit and format-neutral: YAMPDF_WORKER first when approved, then a package-local yampdf-worker/known install layout, then the repository core/target path only inside a repository development checkout. It never guesses PATH or Bun. ESM and CommonJS builds share one resolver implementation and preserve timeout/error classification. A clean temp npm install runs Node 18 over ESM and CJS, executes a pure PDF operation and a real render with an explicitly supplied engine, and records ENGINE_UNAVAILABLE honestly when no engine exists.
- acceptance:
  - "`node tools/scripts/package/node18-smoke.script.mjs` exits 0 and proves a clean external tar/package install resolves its packaged yampdf-worker for ESM and CommonJS without the source checkout on disk."
  - "`node tools/scripts/package/node18-smoke.script.mjs` exits 0 and proves an explicit YAMPDF_WORKER wins, a missing package worker is ENGINE_UNAVAILABLE and no PATH search occurs."
  - "`node tools/scripts/package/node18-smoke.script.mjs` exits 0 and proves Node 18 receives the same framed PDF/error result as Bun contract tests for pure inspect/merge plus an explicitly provisioned render."
  - "`bun test bindings/ts --bail` exits 0."
- shipped-in: `2464d70a4140`
- ledger: {"activeMs":79672,"agent":"gpt-6.2-sol","at":"2026-12-11T00:41:42.672Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/f-5f37066f-S2/preserve-node-smoke-engine-policy","wallMs":79672}
- ledger: {"activeMs":35798,"agent":"gpt-6.2-sol","at":"2026-12-11T00:25:37.798Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5f37066f-S2/node18-offline-consumer","wallMs":35798}

### S3 — Resolve a pinned native Dart Sass executable without Bun or Docker
- **Status**: done
- **Files**: `core/src/styles/styles_service.rs`, `tools/scripts/toolbox/sass-docker.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`, `docker/toolbox/Dockerfile`, `new:core/toolchain/dart-sass-linux-x64.json`, `new:core/tests/styles_package_spec.rs`
- **Gate**: e2e
- **Decisions**: The styles service resolves Sass in this order: explicit YAMPDF_SASS_COMPILER, the pinned package-local native Dart Sass executable, then the repository development-only toolbox wrapper. A clean installed package therefore compiles SCSS/Sass without Bun, Node or Docker. The one toolbox image retains a pinned Dart Sass development path for repository checks and Node 18 packaging evidence, but is never a consumer dependency. Missing/invalid packaged Sass remains a stable COMPILE_FAILED diagnostic; the service does not silently pass SCSS/Sass through or fetch at runtime.
- acceptance:
  - "`cd core && cargo test --release --test styles_package_spec -- --test-threads=1` exits 0 and proves an isolated package-home layout compiles SCSS and Sass through its native executable with PATH/Bun/Docker unavailable."
  - "`cd core && cargo test --release --test styles_package_spec -- --test-threads=1` exits 0 and proves explicit compiler, package-local compiler and repository toolbox fallback have deterministic precedence and identical CSS output."
  - "`cd core && cargo test --release --test styles_package_spec -- --test-threads=1` exits 0 and a missing or tampered native Sass executable returns COMPILE_FAILED without download, fallback CSS or leftover staging files."
  - "`bun run validate` exits 0 and `bun run test:worker` exits 0."
- ledger: {"activeMs":655297,"agent":"gpt-6.2-sol","at":"2026-12-11T00:19:37.297Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5f37066f-S3/packaged-native-sass","wallMs":2900297}
- shipped-in: `4646eff06f10`

### S4 — Package the native artifacts and update release and license truth
- **Status**: done
- **DependsOn**: [S2, S3]
- **Files**: `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `releases/components.json`, `docs/packaging.md`, `bindings/ts/README.md`, `bindings/README.md`, `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`, `.github/workflows/release.yml`, `new:.github/.node-version`
- **Gate**: e2e
- **Decisions**: The Linux x64 slim package includes the built TypeScript ESM/CJS/declaration package, native worker and C ABI, and the pinned native Dart Sass executable in its package-local layout. The build records Dart Sass version, checksum, license and source URL in the generated third-party inventory; no runtime download occurs. Clean install smoke extracts outside the repo, removes Bun/Docker from the consumer PATH, imports/requires the TS package on Node 18 and compiles/render-tests SCSS/Sass through the packaged compiler. Release registry/docs list the exact artifact validation and keep registry publication owner-gated.
- acceptance:
  - "`bun run package` exits 0 and the slim TAR contains ESM/CJS/declaration artifacts, native worker/C ABI and one pinned native Dart Sass executable with checksum and complete license/provenance inventory."
  - "`bun run smoke` exits 0 outside the repository and proves clean Node 18 import, require, worker resolution and SCSS/Sass render with Bun and Docker absent from PATH."
  - "`bun tools/scripts/release/engine/compatibility.script.ts` exits 0 and the release registry declares the built TS and Sass validation inputs without a registry publication."
  - "`bun run validate` exits 0, `bunx tsc --noEmit` exits 0 and the packaging docs no longer tell consumers that Sass requires the toolbox Docker path."
- ledger: {"activeMs":406573,"agent":"gpt-6.2-sol","at":"2026-12-11T00:34:03.573Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5f37066f-S4/slim-sdk-node18-sass","wallMs":406573}
- shipped-in: `8b6aecbea53e`

## dependency graph

```mermaid
graph LR
  T1["S1 ESM/CJS + d.ts build"] --> T2["S2 package-local worker + Node 18 smoke"]
  S3["S3 pinned native Sass resolver"]
  T2 --> I4["S4 slim package + release/license truth"]
  S3 --> I4
```

## risks

- **Dual-module drift:** ESM and CJS could load different behavior. S1/S2 build and execute both from the same package and compare the same worker/error fixtures.
- **Native binary portability:** the slim TAR remains Linux x64 until native runners prove another platform. The proposal does not claim macOS, Windows or other libc portability.
- **Third-party redistribution:** Dart Sass is pinned, checksummed and inventoried under its license; Chrome-for-Testing remains outside the package and outside this proposal.
- **Fallback surprise:** a repo checkout may still use the toolbox, but installed consumers cannot silently inherit that dependency. The external smoke removes Bun and Docker and proves the package-local paths.

## notes

- The Node and Sass implementation tracks are disjoint through S3 and join only where the slim package and release inventory prove the complete install.
- The one existing Docker toolbox remains cumulative development infrastructure; this proposal neither creates another image nor requires Docker in a clean consumer install.
- This proposal updates release registry/docs only. It does not publish packages or create an account/tag/release.

## acceptance

- `bun tools/scripts/package/build-ts-binding.script.ts` exits 0 and emits one loadable ESM entry, one loadable CommonJS entry and declarations for the complete public surface.
- `bun test bindings/ts/test/distribution.test.ts --bail` exits 0 and proves Node 18 can statically import and require the same package artifact without Bun globals or a TypeScript loader.
- `bun test bindings/ts/test/distribution.test.ts --bail` exits 0 and proves declaration resolution exposes the existing render, renderBatch, repeat, merge, split, inspect, compose and save signatures without a required source migration.
- `bunx tsc --noEmit` exits 0.
- `node tools/scripts/package/node18-smoke.script.mjs` exits 0 and proves a clean external tar/package install resolves its packaged yampdf-worker for ESM and CommonJS without the source checkout on disk.
- `node tools/scripts/package/node18-smoke.script.mjs` exits 0 and proves an explicit YAMPDF_WORKER wins, a missing package worker is ENGINE_UNAVAILABLE and no PATH search occurs.
- `node tools/scripts/package/node18-smoke.script.mjs` exits 0 and proves Node 18 receives the same framed PDF/error result as Bun contract tests for pure inspect/merge plus an explicitly provisioned render.
- `bun test bindings/ts --bail` exits 0.
- `cd core && cargo test --release --test styles_package_spec -- --test-threads=1` exits 0 and proves an isolated package-home layout compiles SCSS and Sass through its native executable with PATH/Bun/Docker unavailable.
- `cd core && cargo test --release --test styles_package_spec -- --test-threads=1` exits 0 and proves explicit compiler, package-local compiler and repository toolbox fallback have deterministic precedence and identical CSS output.
- `cd core && cargo test --release --test styles_package_spec -- --test-threads=1` exits 0 and a missing or tampered native Sass executable returns COMPILE_FAILED without download, fallback CSS or leftover staging files.
- `bun run validate` exits 0 and `bun run test:worker` exits 0.
- `bun run package` exits 0 and the slim TAR contains ESM/CJS/declaration artifacts, native worker/C ABI and one pinned native Dart Sass executable with checksum and complete license/provenance inventory.
- `bun run smoke` exits 0 outside the repository and proves clean Node 18 import, require, worker resolution and SCSS/Sass render with Bun and Docker absent from PATH.
- `bun tools/scripts/release/engine/compatibility.script.ts` exits 0 and the release registry declares the built TS and Sass validation inputs without a registry publication.
- `bun run validate` exits 0, `bunx tsc --noEmit` exits 0 and the packaging docs no longer tell consumers that Sass requires the toolbox Docker path.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:15:16.941Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/f-5f37066f-all/node18-and-native-sass-distribution"}
