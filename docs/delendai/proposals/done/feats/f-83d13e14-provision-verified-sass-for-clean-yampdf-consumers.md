---
id: f-83d13e14
title: "Provision verified Sass for clean YamPdf consumers"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:18:29.433Z
shipped-in:
  - "3ee143541d02286c25a593c8118901b5b1a94dff"
  - "d309eb1e510a"
---

# f-83d13e14 — Provision verified Sass for clean YamPdf consumers

## goal

Compile Sass and SCSS in a fresh supported package installation using a checksum-verified runtime provisioned only when needed.

## why

Exact public yampdf 0.11.4 plus its verified Linux x64 glibc worker outside the repository successfully emitted a CSS-only PDF with an extracted styling marker. The equivalent SCSS render failed with COMPILE_FAILED because packaged Sass was unavailable. The same SCSS input succeeded in the development workspace, which confirmed the previous positive run was tooling-assisted and did not qualify consumer provisioning.

## non-goals

- Requiring a toolbox or source checkout at runtime, bundling every platform in the npm SDK, treating plain CSS as Sass-qualified, or publishing to any registry as part of implementation.

## slices

- global_gate: none

### S1 — Implement verified Sass provisioning and unify the manifest
- **Status**: done
- **Files**: `product/yampdf/core/toolchain/dart-sass.json`, `product/yampdf/core/src/styles/mod.rs`, `product/yampdf/core/src/styles/sass_toolchain.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/styles/sass_provision_service.rs`, `product/yampdf/core/src/engine/provision_lock_service.rs`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/io/mod.rs`, `product/yampdf/core/src/io/verified_download_service.rs`, `product/yampdf/core/tests/sass_toolchain_spec.rs`, `product/yampdf/core/tests/styles_service_spec.rs`, `product/yampdf/core/tests/styles_package_spec.rs`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`, `docs/distribution.md`, `docs/packaging.md`, `docs/planning/05-runtime-security.md`
- **Gate**: type
- **Decisions**: Cold online Sass lazily downloads exactly the current host target from the manifest URL into the per-user YamPdf cache. Archive SHA-256, strict archive entry/type/size/expansion limits, and runtime/snapshot/license SHA-256 checks all pass before atomic activation. ZIP uses the existing zip crate; tar.gz is parsed in-process using the locked flate2 dependency. Sass shares the engine provision lock implementation but uses an independent cache namespace. Offline policy is threaded from render job and YAMPDF_OFFLINE; verified prewarmed cache or explicit compiler/package only. CSS is network-independent. Existing YAMPDF_SASS_COMPILER and Linux x64 slim layout remain intact.
- acceptance:
  - "`cargo test --offline --manifest-path product/yampdf/core/Cargo.toml --lib archive_tests -- --test-threads=1` proves synthetic ZIP and tar.gz member verification, path/type/size/entry bounds, atomic activation and cache reuse, corruption rejection, one download across concurrent callers, and zero downloader calls on offline cache miss."
  - "`cargo test --offline --manifest-path product/yampdf/core/Cargo.toml --lib explicit_job_policy_and_core_environment_fallback_are_offline -- --test-threads=1` plus the Sass service/package specs prove explicit job offline policy, core YAMPDF_OFFLINE fallback, plain CSS independence, explicit compiler override, and legacy Linux slim bundle behavior."
  - "`bun run typecheck`, `bun run validate`, and package/runtime smoke unit checks pass; all eight pinned manifest targets remain exact projections of reviewed upstream evidence."
- ledger: {"activeMs":1446461,"agent":"gpt-6-luna","at":"2026-12-14T05:51:48.461Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-83d13e14-S1/provision-verified-sass-for-clean-yampdf","wallMs":3847461}
- shipped-in: `d309eb1e510a`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at d309eb1e510a, validate exit 0 and tests 31/31 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g51): exit 0 with 14 passed, 0 failed, 90 filtered out (2.40s, fully offline) — the … (2) Both ran exactly as declared: the lib filter exit 0 with 1 passed, 0 failed (explicit job offline policy / YAMPDF_OFFLINE fallback); and `cargo test --offline … (3) bun run typecheck exit 0 (bun x tsc --noEmit); bun run validate exit 0 with verdict "validate: PASS"; package/runtime smoke unit checks: `bun test tools/script… — All gates executed verbatim in the review worktree at the tree containing delivery d309eb1e510a (ancestor of HEAD): archive14/14, policy1/1, sass+styles specs13/13 (31 countable tests), smoke3/3, typecheck0, validate PASS, we-check exit0, manifest8/8 exact. Non-goals hold: provisioning stays offline-bounded with verified downloads, no fallback bypasses the verified cache, the manifest pins only official upstream artifacts.

### S2 — Qualify an exact slim package with real styled output outside the checkout
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on the five declared hosted targets (Linux x64/arm64 glibc, macOS x64/arm64, and Windows x64), checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline."
- ledger: {"activeMs":2872435,"agent":"gpt-6-luna","at":"2026-12-14T11:14:36.435Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-83d13e14-S2/qualify-clean-consumer-sass-render","wallMs":17059435}
- shipped-in: `8208d9ca12ff`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 3ee143541d02, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Hosted run 49271625444 passed the five declared targets with cold, warm and offline Sass proof plus pinned PDF.js text and fill-color oracle. — Independent Luna review accepts only the five declared hosted targets and exact installed-package evidence; no claim for untested platforms or SDKs.

## acceptance

- `cargo test --offline --manifest-path product/yampdf/core/Cargo.toml --lib archive_tests -- --test-threads=1` proves synthetic ZIP and tar.gz member verification, path/type/size/entry bounds, atomic activation and cache reuse, corruption rejection, one download across concurrent callers, and zero downloader calls on offline cache miss.
- `cargo test --offline --manifest-path product/yampdf/core/Cargo.toml --lib explicit_job_policy_and_core_environment_fallback_are_offline -- --test-threads=1` plus the Sass service/package specs prove explicit job offline policy, core YAMPDF_OFFLINE fallback, plain CSS independence, explicit compiler override, and legacy Linux slim bundle behavior.
- `bun run typecheck`, `bun run validate`, and package/runtime smoke unit checks pass; all eight pinned manifest targets remain exact projections of reviewed upstream evidence.
- `bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on the five declared hosted targets (Linux x64/arm64 glibc, macOS x64/arm64, and Windows x64), checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:18:42.710Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-83d13e14-all-G2/work"}
