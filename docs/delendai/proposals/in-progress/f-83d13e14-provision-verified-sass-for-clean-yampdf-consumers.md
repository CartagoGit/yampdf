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
- **Files**: `new:product/yampdf/core/toolchain/dart-sass.json`, `del:product/yampdf/core/toolchain/dart-sass-linux-x64.json`, `product/yampdf/core/src/styles/mod.rs`, `new:product/yampdf/core/src/styles/sass_toolchain.rs`, `product/yampdf/core/src/styles/styles_service.rs`, `new:product/yampdf/core/tests/sass_toolchain_spec.rs`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`, `docs/distribution.md`, `docs/packaging.md`
- **Gate**: type
- **Decisions**: Use the independently verified Sass provisioning checkpoint as the sole source for the Rust-owned versioned manifest. Represent eight official release targets (Linux x64/arm64 glibc and musl, macOS x64/arm64, Windows x64/arm64) with exact archive URL/format/size/SHA, runtime member path/size/SHA, snapshot size/SHA, and license path/size/SHA. Add a Rust parser and exact target policy test. Migrate styles, package builder/install smoke, toolbox arguments and distribution docs to this same manifest; delete the duplicate Linux-only pin. Keep current Linux x64 slim package assets and behavior unchanged. This slice does not yet provision runtime assets; lazy download/cache/locking/extraction work is subsequent implementation.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --test sass_toolchain_spec -- --test-threads=1` verifies all eight reviewed target URLs, formats, byte limits, archive/member digests, license member identity and Linux x64 compatibility projection from the single core manifest."
  - "`bun run typecheck`, `bun run validate` and the package/runtime smoke unit checks pass; all existing Linux x64 static Sass packaging still reads the central manifest with unchanged file layout and runtime behavior."

### S2 — Qualify an exact slim package with real styled output outside the checkout
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on independently verified targets, checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline."

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --test sass_toolchain_spec -- --test-threads=1` verifies all eight reviewed target URLs, formats, byte limits, archive/member digests, license member identity and Linux x64 compatibility projection from the single core manifest.
- `bun run typecheck`, `bun run validate` and the package/runtime smoke unit checks pass; all existing Linux x64 static Sass packaging still reads the central manifest with unchanged file layout and runtime behavior.
- `bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on independently verified targets, checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:18:42.710Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-83d13e14-all-G2/work"}
