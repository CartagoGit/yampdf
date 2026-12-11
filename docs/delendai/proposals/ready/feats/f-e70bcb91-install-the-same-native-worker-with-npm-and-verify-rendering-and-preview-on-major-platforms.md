---
id: f-e70bcb91
title: "Install the same native worker with npm and verify rendering and Preview on major platforms"
kind: feat
status: ready
type: proposal
track: distribution
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:01:24.207Z
---

# f-e70bcb91 — Install the same native worker with npm and verify rendering and Preview on major platforms

## goal

Prove a clean, ordinary TypeScript package install, offline PDF operations, and rendered Preview on Linux, macOS, and Windows with platform evidence and one shared native worker contract.

## why

Native offline proposal f-bd2cd0e5 verifies raw worker behavior, while the TS package still looks for an extensionless Linux worker in its package, the slim builder hardcodes Linux x64 and a shared-object filename, and core engine pins only a Linux x64 browser. These are independent product gaps. See the npm platform filters at https://docs.npmjs.com/cli/v11/configuring-npm/package-json/, available native hosted runner labels at https://docs.github.com/en/actions/reference/runners/github-hosted-runners, and Chrome for Testing platform coverage at https://github.com/GoogleChromeLabs/chrome-for-testing#supported-platforms.

## non-goals

- Create npm scopes or publish registries, release assets, packages, test binaries, or deployments.
- Claim portability for optional signing, Sass toolchains or server-side Docker projections based on offline or basic rendering tests.
- Start downloads, invoke compilers, use Docker, or search PATH on import or installation. Browser provisioning remains explicit and verified.

## slices

- global_gate: none

### S1 — Install a locally packed npm SDK with its matching native worker
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/src/version.service.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `new:libs/native/platform-package.service.ts`, `new:tools/scripts/package/npm-native-pack.script.ts`, `new:tools/scripts/package/npm-native-smoke.script.ts`
- **Gate**: e2e
- **Decisions**: Use one validated host target identifier for artifact assembly and SDK resolution. Stage exact worker-version optional packages filtered by OS, CPU and, where applicable, libc; test all generated manifests from the same package source. Resolve only configured worker override, matching installed worker dependency or existing bundled/checkout paths, respecting Windows executable naming. Preserve imports without work, and do not rely on publish-time or install-time compile scripts. Validate local tarballs from an outside consumer with networks off and no explicit worker override. No new registry account or namespace purchase.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves deterministic target selection, platform filename, override precedence and typed unsupported/missing worker guidance."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` installs local npm packs in an empty consumer directory with scripts and network disabled, imports ESM and CJS, runs real offline merge and inspect and verifies cleanup with paths containing spaces. No global worker or Bun runtime is needed by the consumer."

### S2 — Provision and launch a verified renderer by native platform
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `product/yampdf/core/tests/engine_startup_spec.rs`, `apps/preview/tests/devtools-browser.helper.ts`, `tools/scripts/package/build-package.script.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing pinned and offline engine policy, activation trust and process ownership with a digest and executable path for each certified browser archive. Provision independently for Linux glibc x64/ARM64, macOS Intel/ARM64 and Windows x64 when official pinned artifacts are available. Chrome for Testing does not currently list Windows ARM64; prove offline worker there and investigate separate native browser provenance before claiming render. Treat Linux musl similarly until its renderer is verified. Feed the catalog to Preview browser setup and native archives from the same source; retain the local installed browser override and documented trust model.
- acceptance:
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test engine_startup_spec -- --test-threads=1` verifies local integrity, corrupt-pin refusal, successful native launch and cleanup."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exercises the installed browser, published output, preset and both locales at real viewport sizes."

### S3 — Run clean npm install and Preview on native targets and record exact evidence
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `new:.github/workflows/native-consumer.yml`, `docs/packaging.md`, `docs/planning/support-matrix.json`, `docs/planning/es/support-matrix.json`
- **Gate**: e2e
- **Decisions**: Reuse the exact native platform job evidence from f-bd2cd0e5 and exercise the real local package from a temporary consumer directory on corresponding standard hosted runners. Expand to hosted Intel macOS and Windows ARM64 by demonstrated stage, plus Linux musl in an isolated Linux test where feasible. Report exact runner, architecture, tool versions, browser mode and retained no-network install/render/cleanup checks; announce only combinations independently proven. Keep optional signing and projections explicit in support results.
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` and `bun test apps/preview/tests/design.spec.ts --bail` pass on native platforms for every claimed stage, with exact hosted evidence linked."
  - "`bun run validate` verifies synchronized support matrix statements and release gates."

## acceptance

- `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves deterministic target selection, platform filename, override precedence and typed unsupported/missing worker guidance.
- `bun tools/scripts/package/npm-native-smoke.script.ts` installs local npm packs in an empty consumer directory with scripts and network disabled, imports ESM and CJS, runs real offline merge and inspect and verifies cleanup with paths containing spaces. No global worker or Bun runtime is needed by the consumer.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test engine_startup_spec -- --test-threads=1` verifies local integrity, corrupt-pin refusal, successful native launch and cleanup.
- `bun test apps/preview/tests/design.spec.ts --bail` exercises the installed browser, published output, preset and both locales at real viewport sizes.
- `bun tools/scripts/package/npm-native-smoke.script.ts` and `bun test apps/preview/tests/design.spec.ts --bail` pass on native platforms for every claimed stage, with exact hosted evidence linked.
- `bun run validate` verifies synchronized support matrix statements and release gates.
