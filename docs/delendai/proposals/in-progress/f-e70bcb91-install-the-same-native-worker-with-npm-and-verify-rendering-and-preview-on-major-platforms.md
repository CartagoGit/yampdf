---
id: f-e70bcb91
title: "Install the same native worker with npm and verify rendering and Preview on major platforms"
kind: feat
status: in-progress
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
- **Files**: `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `new:libs/native/platform-package.service.ts`, `tools/scripts/package/build-ts-binding.script.ts`, `new:tools/scripts/package/npm-native-pack.script.ts`, `new:tools/scripts/package/npm-native-smoke.script.ts`, `new:tools/scripts/package/npm-native-registry-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.spec.ts`, `tools/scripts/release/engine/compatibility.script.ts`, `new:tools/scripts/release/engine/native_dependencies.service.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: e2e
- **Decisions**: Use one native target catalog for assembly, module resolution and platform package metadata. Generate root SDK optional dependencies from the core release ledger version. Keep pre-install imports side-effect-free, retain explicit and bundled fallback behavior, and test one packed SDK alone through a local-only synthetic registry. Verify actual runtime operations where locally available and require native evidence before announcing other targets.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/distribution.test.ts tools/scripts/release/engine/tests/compatibility.spec.ts --bail` verifies deterministic cross-target metadata and compatibility-ledger dependency regeneration."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` installs local npm packs in an empty consumer directory with scripts and external network disabled, exercises ESM/CJS, then verifies merge, inspect and cleanup."
  - "`bun tools/scripts/package/npm-native-registry-smoke.script.ts` proves that installing the SDK name by itself auto-selects the matching optional native provider, skips a mismatching provider and never publishes to a registry."
  - "`bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors."
  - "`bun run typecheck` and `bun run validate` pass without changing the existing public platform identifier."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/compatibility.spec.ts @68f9551
- ledger: {"activeMs":81621,"agent":"gpt-6.2-sol","at":"2026-12-11T22:26:42.621Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e70bcb91-S1/install-the-matching-native-npm-worker","wallMs":2116621}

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

- `bun test product/yampdf/bindings/ts/test/distribution.test.ts tools/scripts/release/engine/tests/compatibility.spec.ts --bail` verifies deterministic cross-target metadata and compatibility-ledger dependency regeneration.
- `bun tools/scripts/package/npm-native-smoke.script.ts` installs local npm packs in an empty consumer directory with scripts and external network disabled, exercises ESM/CJS, then verifies merge, inspect and cleanup.
- `bun tools/scripts/package/npm-native-registry-smoke.script.ts` proves that installing the SDK name by itself auto-selects the matching optional native provider, skips a mismatching provider and never publishes to a registry.
- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors.
- `bun run typecheck` and `bun run validate` pass without changing the existing public platform identifier.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test engine_startup_spec -- --test-threads=1` verifies local integrity, corrupt-pin refusal, successful native launch and cleanup.
- `bun test apps/preview/tests/design.spec.ts --bail` exercises the installed browser, published output, preset and both locales at real viewport sizes.
- `bun tools/scripts/package/npm-native-smoke.script.ts` and `bun test apps/preview/tests/design.spec.ts --bail` pass on native platforms for every claimed stage, with exact hosted evidence linked.
- `bun run validate` verifies synchronized support matrix statements and release gates.
