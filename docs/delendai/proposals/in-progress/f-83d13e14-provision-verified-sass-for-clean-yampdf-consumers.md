---
id: f-83d13e14
title: "Provision verified Sass for clean YamPdf consumers"
kind: feat
status: in-progress
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:18:29.433Z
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

### S1 — Define one verified Rust Sass manifest and migrate existing consumers
- **Status**: pending
- **Files**: `product/yampdf/core/toolchain/dart-sass.json`, `product/yampdf/core/toolchain/dart-sass-linux-x64.json`, `product/yampdf/core/src/styles/mod.rs`, `product/yampdf/core/src/styles/sass_toolchain.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/tests/sass_toolchain_spec.rs`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`, `docs/distribution.md`, `docs/packaging.md`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/src/engine/provision_lock_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/styles/sass_provision_service.rs`, `product/yampdf/core/tests/sass_provision_spec.rs`, `product/yampdf/core/tests/fixtures/sass/*`, `product/yampdf/core/tests/styles_service_spec.rs`, `product/yampdf/core/tests/styles_package_spec.rs`, `docs/planning/05-runtime-security.md`
- **Gate**: type
- **Decisions**: Cold online Sass lazily downloads exactly the current host target from the manifest URL into the per-user YamPdf cache. Archive SHA-256, strict archive entry/type/size/expansion limits, and runtime/snapshot/license SHA-256 checks all pass before atomic activation. ZIP uses the existing zip crate; tar.gz is parsed in-process using the locked flate2 dependency. Sass shares the engine provision lock implementation but uses an independent cache namespace. Offline policy is threaded from render job and YAMPDF_OFFLINE; verified prewarmed cache or explicit compiler/package only. CSS is network-independent. Existing YAMPDF_SASS_COMPILER and Linux x64 slim layout remain intact.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --test sass_provision_spec -- --test-threads=1` proves CSS avoids provisioning, Sass first use downloads only the exact host target, verifies archive and three required members, extracts only regular expected files within byte/entry limits, locks concurrent provisioning and atomically activates a provenance record; corrupt and unsupported caches fail closed."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --test styles_service_spec --test styles_package_spec -- --test-threads=1` proves explicit override and legacy slim bundle behavior, per-user cache reuse, job/global offline no-network behavior, and no Sass provisioning for plain CSS."
  - "`bun run typecheck`, `bun run validate`, and package/runtime smoke unit checks pass; the existing Linux x64 slim layout and Sass override remain supported."

### S2 — Qualify an exact slim package with real styled output outside the checkout
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on independently verified targets, checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline."

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --test sass_provision_spec -- --test-threads=1` proves CSS avoids provisioning, Sass first use downloads only the exact host target, verifies archive and three required members, extracts only regular expected files within byte/entry limits, locks concurrent provisioning and atomically activates a provenance record; corrupt and unsupported caches fail closed.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --test styles_service_spec --test styles_package_spec -- --test-threads=1` proves explicit override and legacy slim bundle behavior, per-user cache reuse, job/global offline no-network behavior, and no Sass provisioning for plain CSS.
- `bun run typecheck`, `bun run validate`, and package/runtime smoke unit checks pass; the existing Linux x64 slim layout and Sass override remain supported.
- `bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on independently verified targets, checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:18:42.710Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-83d13e14-all-G2/work"}
