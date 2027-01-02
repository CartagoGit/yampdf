---
id: f-e70bcb91
title: "Install the same native worker with npm and verify rendering and Preview on major platforms"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:01:24.207Z
shipped-in:
  - "f7ee615aea823ef95679fea5b718d9d2c8881388"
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
- **Status**: done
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
- shipped-in: `d84b397cfbf0`
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/compatibility.spec.ts @68f9551
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-7cf24abb
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/compatibility.spec.ts @68f9551
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/compatibility.spec.ts @68f9551
- review-log: requested_changes by mai-code-2-flash — S1 has one unmet acceptance gate: profiles.json is absent for the named consumer/runtime smoke.; unmet: `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts --profiles=profiles.json` proves the same two local tarballs against explicit Node and TypeScript runtime profiles, including historical compiler floors. => Ran once from G12; it exited before smoke setup with ENOENT open profiles.json. The worktree search found no profiles.json, and tools/scripts/package/consumer-runtime-smoke.script.ts only reads the named file and defines no fallback or generator.

### S2 — Share managed Linux GNU browser pins across the engine and tooling
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `.github/workflows/nightly.yml`, `.github/workflows/pr.yml`, `.github/workflows/release.yml`, `docs/engine-management.md`, `new:product/yampdf/core/build.rs`, `new:product/yampdf/core/src/engine/engine_toolchain.rs`, `new:product/yampdf/core/toolchain/chrome-headless-shell.json`, `new:tools/scripts/rust/chrome-toolchain.helper.ts`, `new:tools/scripts/rust/chrome-toolchain.spec.ts`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/engine/mod.rs`, `product/yampdf/core/tests/engine_spec.rs`, `product/yampdf/core/tests/engine_status_spec.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`, `tools/scripts/bindings/test-bindings.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: e2e
- **Decisions**: Use one Chrome for Testing manifest keyed by the native package target for Linux GNU x64 and ARM64. Preserve the existing x64 archive, digest and cache path, and keep both explicit engine overrides. The Rust manager owns verification and activation; tool scripts consume the same target data across native fixtures, parity and binding tests. Key hosted caches by manifest hash and architecture. Record ARM64 archive integrity separately from real native ARM64 execution in S3.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test engine_spec --test engine_status_spec --test engine_trust_spec --test worker_engine_trust_spec -- --test-threads=1` verifies local integrity, corrupt-pin refusal, status shape and owned process cleanup."
  - "`bun test tools/scripts/rust/chrome-toolchain.spec.ts` and `bun run test:engine:status` verify the manifest mapping, override precedence and x64 pin compatibility."
  - "`bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture."
- criterion-evidence: 2 fail tools/scripts/rust/chrome-toolchain.spec.ts @593c669
- ledger: {"activeMs":111507,"agent":"gpt-6.2-sol","at":"2026-12-11T22:47:30.507Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e70bcb91-S2/resolve-pinned-chromium-by-linux-target","wallMs":111507}
- shipped-in: `824864a405ec`
- criterion-evidence: 2 fail tools/scripts/rust/chrome-toolchain.spec.ts @593c669
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-4c866f14
- criterion-evidence: 2 fail tools/scripts/rust/chrome-toolchain.spec.ts @593c669
- criterion-evidence: 2 fail tools/scripts/rust/chrome-toolchain.spec.ts @593c669
- review-log: requested_changes by mai-code-2-flash — S2 changes in G13: Rust engine/worker targets 19/19, Chrome toolchain 2/2, status parity PASS, fixtures 7/7 and validate PASS; worker parity remains blocked by Python binding runtime/engine setup errors.; unmet: `bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture. => fixtures 7/7 passed and validate passed, but test:worker failed in the Python binding suite because the native worker/engine overrides were unavailable/invalid and scratch directories were missing

### S3 — Certify local npm installation and managed rendering on native Linux ARM64
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:.github/workflows/native-consumer.yml`, `new:tools/scripts/package/managed-renderer-smoke.script.ts`
- **Gate**: e2e
- **Decisions**: Exercise an empty npm consumer on a standard native Linux ARM64 runner using local tarballs and disabled install scripts. Verify the packaged worker matches the binary exercised by the renderer smoke. Provision the checksum-pinned ARM64 Chrome through the native manager, render one trusted local document in offline mode, inspect its exact geometry and verify owned browser cleanup. Retain the package and render receipts for the exact runner revision. Continue the offline PDF worker coverage on macOS and Windows and add native managed render through the platform-specific proof in following slices.
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` passes on native ARM64 and exercises real ESM and CJS consumers of the matching local worker package."
  - "`bun tools/scripts/package/managed-renderer-smoke.script.ts` verifies the same worker digest, verified managed Chrome, exact native page geometry and owned process cleanup."
  - "`bun run typecheck` and `bun run validate` pass and the hosted ARM64 run records its exact tested revision."
- shipped-in: `391cfd179195`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f7ee615aea82, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) hosted Linux ARM64 job 150573438856 in run 48955820789 passed the npm SDK/worker installation step at exact SHA f7ee615a (2) hosted Linux ARM64 job 150573438856 passed Render with the verified engine offline and native Preview steps at exact SHA f7ee615a (3) bun run typecheck exited 0 and bun run validate passed; hosted run 48955820789 records head f7ee615aea823ef95679fea5b718d9d2c8881388 — S3 independently approved in G13 from exact Linux ARM64 hosted run 48955820789 plus fresh typecheck/validate evidence.

### S4 — Certify local npm installation and managed rendering on native macOS ARM64
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `.github/workflows/native-consumer.yml`, `product/yampdf/core/toolchain/chrome-headless-shell.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/engine/engine_toolchain.rs`, `tools/scripts/package/managed-renderer-smoke.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/rust/chrome-toolchain.spec.ts`, `tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/native.helper.ts`, `docs/engine-management.md`
- **Gate**: e2e
- **Decisions**: Qualify the official macOS ARM64 pin with sandboxed execution on an Apple Silicon runner. Canonicalize the temporary npm consumer path before comparing resolved modules. Reuse the Linux workflow and receipt structure. Query native engine status directly through the manager command. Validate the scoped native process detector against a live harmless probe before trusting the cleanup result. Claim the ordinary installed npm and direct offline render paths only on the exact certified revision.
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves that Node ESM and CJS find the matching optional macOS ARM64 package in a real local npm install, including a symlinked system temporary path."
  - "`bun tools/scripts/package/managed-renderer-smoke.script.ts` verifies the same worker digest, managed browser, native page geometry and owned process cleanup, with passing exact receipts on Linux and macOS ARM64."
  - "`bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy."
- shipped-in: `55dd42963c45`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-214246ae
- review-log: requested_changes by mai-code-2-flash — S4 changes in G12: macOS ARM64 npm and offline managed-render steps passed, but exact hosted run 48955820789 failed startup cleanup and skipped Preview; default-sandbox Preview evidence is incomplete.; unmet: `bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy. => hosted run 48955820789: macOS ARM64 local npm and managed-render smoke passed, but `Verify native startup failure cleanup` failed at engine_startup_spec.rs:155 with `Os { code: 35, kind: WouldBlock, message: "Resource temporarily unavailable" }`; the macOS Preview step was skipped.

### S5 — Certify local npm installation and managed rendering on native macOS Intel
- **Status**: done
- **DependsOn**: [S4]
- **Files**: `.github/workflows/native-consumer.yml`, `product/yampdf/core/toolchain/chrome-headless-shell.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/engine/engine_toolchain.rs`, `tools/scripts/rust/chrome-toolchain.spec.ts`, `docs/engine-management.md`, `docs/packaging.md`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: Qualify the official Intel pin on a native Intel runner. Reuse the same npm pack and scoped renderer smoke as Apple Silicon. Keep the default browser sandbox and preserve existing ARM64 evidence.
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves that Node ESM and CJS find the matching optional macOS Intel package in a real local npm install."
  - "`bun tools/scripts/package/managed-renderer-smoke.script.ts` verifies the same worker digest, managed browser, native page geometry and owned process cleanup, with passing exact receipts on Linux ARM64, macOS ARM64 and macOS Intel."
  - "`bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy."
- shipped-in: `21fd6cd07ef8`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-d144132e
- review-log: requested_changes by mai-code-2-flash — S5 changes in G12: macOS Intel npm and offline managed-render steps passed, but exact hosted run 48955820789 failed startup cleanup and skipped Preview; default-sandbox Preview evidence is incomplete.; unmet: `bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy. => hosted run 48955820789: macOS Intel local npm and managed-render smoke passed, but `Verify native startup failure cleanup` failed at engine_startup_spec.rs:155 with `Os { code: 35, kind: WouldBlock, message: "Resource temporarily unavailable" }`; the macOS Preview step was skipped.

### S6 — Qualify native Windows browser ownership
- **Status**: done
- **DependsOn**: [S5, S1, S2, S3, S4]
- **Files**: `product/yampdf/core/toolchain/chrome-headless-shell.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/io/process_guard.rs`, `product/yampdf/core/src/io/mod.rs`, `new:product/yampdf/core/src/io/windows_browser_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `docs/engine-management.md`, `.github/workflows/native-consumer.yml`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/package/managed-renderer-smoke.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/rust/chrome-toolchain.helper.ts`, `tools/scripts/rust/native.helper.ts`, `new:product/yampdf/core/tests/windows_engine_spec.rs`
- **Gate**: e2e
- **Decisions**: Qualify official pins on Windows x64 only when the managed browser launches, renders and cleans up on native runners. Own the renderer and version verifier through their native process lifetime, using a private Windows Job Object when the runner supports it. Keep configured renderer overrides available on unsupported targets. Qualify Windows ARM64 and Linux musl only when suitable upstream artifacts and runtime evidence exist.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test windows_engine_spec -- --ignored` renders the exact document on Windows x64 with the default browser sandbox, a verified pin and correct PDF text and geometry."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib io::windows_browser_service::tests -- --test-threads=1` proves that dropping the job stops a live child and a descendant."
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves offline npm install and ESM and CJS use of the installed Windows worker. The hosted renderer smoke verifies the same binary digest, rendered geometry and zero owned orphan processes."
- ledger: {"activeMs":1880046,"agent":"gpt-6.2-sol","at":"2026-12-12T01:18:50.046Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e70bcb91-S6/own-native-windows-browser-tree","wallMs":1880046}
- shipped-in: `744a69d0c62f`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-549e3f1b
- review-log: requested_changes by mai-code-2-flash — S6 changes in G12: Windows x64 engine geometry and process-tree cancellation passed in hosted run 48955820789, but npm/ESM-CJS and offline renderer receipts remain unproven by the PowerShell timeout.; unmet: `bun tools/scripts/package/npm-native-smoke.script.ts` proves offline npm install and ESM and CJS use of the installed Windows worker. The hosted renderer smoke verifies the same binary digest, rendered geometry and zero owned orphan processes. => hosted Windows npm smoke failed with `Windows process evidence failed: SystemError: spawnSync powershell.exe ETIMEDOUT`; `Render offline through the certified npm worker` was skipped.

### S7 — Verify the installed engine through Preview and cancellation on native platforms
- **Status**: done
- **DependsOn**: [S4, S5, S6]
- **Files**: `.github/workflows/native-consumer.yml`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `tools/scripts/rust/native.helper.ts`, `product/yampdf/core/tests/engine_startup_spec.rs`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: Verify installed browser use through the actual Preview surface, covering both locales and native viewports. Preserve the full Linux Design suite and the toolbox boundary for server projections. Prove successful close, startup failure and abrupt cancellation against suite-owned children before claiming process cleanup across those paths. Record each platform and capability independently. Record real npm installation separately from Preview using the native renderer.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'native HTML/CSS Preview publishes the visible PDF'` exercises the verified installed browser through the actual Preview on each qualified native runner. Prove both locales, desktop and mobile, a preset, final page geometry, identical published bytes and digest, a visible matching PDF canvas, and successful close of the owned browser and profile."
  - "`bun test apps/preview/tests/design.spec.ts --bail` preserves the full Design suite, including isolated server projection, on Linux with the project toolbox."
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` verifies startup-failure cleanup on each exact qualified host target."
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --lib a_child_dies_with_its_parent -- --test-threads=1` and `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib io::windows_browser_service::tests -- --test-threads=1` qualify abrupt cancellation only for the mechanism and exact native targets each command exercises. Keep unsupported combinations unclaimed. Record SDK installation independently through the managed-renderer and npm-native-smoke receipts."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f086985
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @f086985
- ledger: {"activeMs":1105306,"agent":"gpt-6.2-sol","at":"2026-12-12T09:02:46.306Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e70bcb91-S7/install-the-same-native-worker-with-npm-and","wallMs":1105306}
- shipped-in: `5dd215c7f1af`
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f086985
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @f086985
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-8a02c12b
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f086985
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @f086985
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f086985
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @f086985
- review-log: requested_changes by mai-code-2-flash — S7 changes in G12: Linux startup/cancellation passed, Linux native PDF test passed and typecheck/validate passed, but macOS/Windows Preview/startup coverage and Linux reload draft retention block full acceptance.; unmet: `bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'native HTML/CSS Preview publishes the visible PDF'` exercises the verified installed browser through the actual Preview on each qualified native runner. Prove both locales, desktop and mobile, a preset, final page geometry, identical published bytes and digest, a visible matching PDF canvas, and successful close of the owned browser and profile. => hosted run 48955820789 passed Linux x64/ARM64 Preview, but macOS ARM64/Intel and Windows x64 Preview steps were skipped after macOS startup or Windows npm failures.; unmet: `bun test apps/preview/tests/design.spec.ts --bail` preserves the full Design suite, including isolated server projection, on Linux with the project toolbox. => G12 design.spec.ts failed at 390x844: draftRetained=false instead of true after stylesheet reload; the native HTML/CSS test itself passed.; unmet: `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` verifies startup-failure cleanup on each exact qualified host target. => Linux startup passed locally and in hosted Linux jobs; macOS ARM64/Intel startup failed with Resource temporarily unavailable and Windows startup was skipped after the npm timeout.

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
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test windows_engine_spec -- --ignored` renders the exact document on Windows x64 with the default browser sandbox, a verified pin and correct PDF text and geometry.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib io::windows_browser_service::tests -- --test-threads=1` proves that dropping the job stops a live child and a descendant.
- `bun tools/scripts/package/npm-native-smoke.script.ts` proves offline npm install and ESM and CJS use of the installed Windows worker. The hosted renderer smoke verifies the same binary digest, rendered geometry and zero owned orphan processes.
- `bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'native HTML/CSS Preview publishes the visible PDF'` exercises the verified installed browser through the actual Preview on each qualified native runner. Prove both locales, desktop and mobile, a preset, final page geometry, identical published bytes and digest, a visible matching PDF canvas, and successful close of the owned browser and profile.
- `bun test apps/preview/tests/design.spec.ts --bail` preserves the full Design suite, including isolated server projection, on Linux with the project toolbox.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test engine_startup_spec -- --test-threads=1` verifies startup-failure cleanup on each exact qualified host target.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --lib a_child_dies_with_its_parent -- --test-threads=1` and `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib io::windows_browser_service::tests -- --test-threads=1` qualify abrupt cancellation only for the mechanism and exact native targets each command exercises. Keep unsupported combinations unclaimed. Record SDK installation independently through the managed-renderer and npm-native-smoke receipts.
