---
id: x-a1b6efa1
title: "Use the existing pinned Rust toolbox when developer builds lack Cargo"
kind: fix
status: review
type: proposal
track: infra
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:24:53.096Z
---

# x-a1b6efa1 — Use the existing pinned Rust toolbox when developer builds lack Cargo

## goal

Let developers build the native core and engine manager from source on compatible Linux x64 glibc hosts without installing Cargo on the host. Keep host builds, cache ownership, verified artifact publication and release safeguards intact.

## why

Retired proposal x-8a66f90a and commit 3f17dbd9ef84c17e6e493f5c9ff4e321a466bc1b identified a real missing-Cargo failure. Preserve that intent and provenance selectively. Commit 57e25d2a5 already pins Rust in the toolbox, f08ddf352 moved the crate, e5989dc19 relocated Preview utilities and 4dc4d1af8, cb5cb0deb and 6838b3237 now own locked builds, target sharing and runnable engine checks. Applying the old patch would bypass these safeguards.

## non-goals

- Installing tools on the host, rebuilding or pulling the toolbox automatically, adding another image, or modifying CI compiler and browser pins.
- Changing release certification, the product contract, or the behavior of installed SDKs.

## slices

- global_gate: none

### S1 — Resolve a safe developer route for locked build and engine commands
- **Status**: review
- **Files**: `new:tools/scripts/rust/cargo-route.service.ts`, `new:tools/scripts/rust/cargo-route.spec.ts`, `tools/scripts/rust/cargo-cache.service.ts`, `tools/scripts/toolbox/toolbox.script.ts`, `tools/scripts/engine/fetch-engine.spec.ts`
- **Gate**: type
- **Decisions**: Keep the host as default and respect YAMPDF_TOOLCHAIN=host or toolbox. Choose the existing local toolbox only for a missing host Cargo or explicit request on a compatible Linux x64 glibc runtime. Bind the inspected image identity to cache and execution, use caller ownership and bounded writable directories, protect source and preserve target locks, transactional output checks and engine-only builds. Keep route diagnostics off machine-readable stdout. Never retry a failed compiler through Docker.
- acceptance:
  - "Run `bun test tools/scripts/rust/cargo-route.spec.ts tools/scripts/rust/cargo-cache.spec.ts tools/scripts/engine/fetch-engine.spec.ts` for explicit, missing, unavailable and incompatible routes, locked arguments, target isolation, ownership, failed builds and verifier checks."
  - "Run `bun run typecheck` and `bun run validate` and verify a clean diff with `git diff --check`."
  - "Run `bun test tools/scripts/rust/cargo-route.spec.ts` with the opt-in local toolbox fixture to compile a disposable offline Rust crate, prove host-loadable artifacts and check engine-only publication without a pull or image rebuild."
- shipped-in: `30164f1551af`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S2 — Qualify Preview native artifacts and bounded auxiliary builds
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `libs/native/native.helper.ts`, `tools/scripts/rust/native.helper.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Preserve explicit trusted developer artifact selection and prebuilt reuse. Reuse the build entry point across native, worker and synchronous and asynchronous engine paths. Keep existing deadlines, cancellation, process ownership and verified browser policy.
- acceptance:
  - "Run `bun test tools/scripts/rust/native.helper.spec.ts` to cover absent Cargo, invalid and valid developer overrides, warm reuse, cancellation and timeout cleanup."
  - "Run `bun test apps/preview/tests/preview.spec.ts` on a compatible host with Cargo absent and the managed engine prepared. Verify Preview startup, render, inspection and engine status."
- shipped-in: `f799704b8216`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S3 — Qualify package builds with matching source notices and SBOM evidence
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/build-package.script.ts`, `new:tools/scripts/package/native-package-cargo.service.ts`, `tools/scripts/package/native-notices.spec.ts`, `tools/scripts/package/native-sbom.spec.ts`
- **Gate**: e2e
- **Decisions**: Use one toolchain for locked builds, Cargo metadata and rustc target detection. Preserve feature selection, source notice access, signing and SDK output layout from 970e75fe2 and bc7b99224. Keep certified release paths explicit.
- acceptance:
  - "Run `bun test tools/scripts/package/native-notices.spec.ts tools/scripts/package/native-sbom.spec.ts` for metadata, source mapping, license inventory and digest parity."
  - "Run `bun run package` in disposable local stages with host Cargo and with the compatible toolbox. Verify the default, signing and native SDK archives, notices and SBOM."
- shipped-in: `247e3324498b`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S4 — Qualify isolated test and offline fixture commands
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `tools/scripts/rust/cargo-cache.service.ts`, `tools/scripts/rust/cargo-cache.spec.ts`, `tools/scripts/fixtures/image-corpus.script.ts`, `tools/scripts/rust/parity.script.ts`
- **Gate**: e2e
- **Decisions**: Handle test-only paths, input fixtures, controlled offline caches and explicit image outputs without exporting the host environment. Preserve existing parity and fixture semantics and isolate target identities.
- acceptance:
  - "Run `bun test tools/scripts/rust/cargo-cache.spec.ts` for offline image generation, test-only mounts, host ownership and cleanup on failure."
  - "Run `bun tools/scripts/rust/parity.script.ts` through the compatible route and confirm native parity and no unexpected host writes."
- shipped-in: `f799704b8216`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S5 — Provide the OpenSSL development files required by the optional signing worker in the existing toolbox
- **Status**: review
- **DependsOn**: [S3, S1]
- **Files**: `docker/toolbox/Dockerfile`, `tools/scripts/toolbox/toolbox-build.spec.ts`, `docs/packaging.md`, `tools/scripts/package/smoke-signing.script.ts`, `tools/scripts/package/native-package-cargo.service.ts`, `tools/scripts/package/native-sbom.spec.ts`, `tools/scripts/rust/cargo-route.service.ts`, `tools/scripts/rust/cargo-route.spec.ts`
- **Gate**: e2e
- **Decisions**: Cargo.lock resolves openssl-sys 0.9.119 without openssl-src. The pdf-signatures graph enables no vendored feature. The installed Debian toolbox provides libssl3 and pkg-config but lacks openssl.pc and openssl/ssl.h. Add the matching pinned libssl-dev package to the existing shared image and document the distinction between build headers and runtime libraries. Keep the standard worker free of signing dependencies and preserve the package checksum and notice checks. Qualify through a coordinated rebuild in isolation.
- acceptance:
  - "Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` to cover the existing build recipe and the signing prerequisites."
  - "Run `bun run toolbox build` followed by `bun run toolbox run --offline pkg-config --modversion openssl` on the isolated qualification host. Verify OpenSSL 3 and the development headers in the existing image."
  - "Run `YAMPDF_TOOLCHAIN=toolbox bun run package:signing` and `bun run smoke:signing` in a clean local stage. Verify standard and signing archive separation, checksums, additional notices and the synthetic signing consumer."
  - "Run `bun run validate` to retain the repository policy and packaging checks."
- shipped-in: `72e3011cec0d`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/rust/cargo-route.spec.ts tools/scripts/rust/cargo-cache.spec.ts tools/scripts/engine/fetch-engine.spec.ts` for explicit, missing, unavailable and incompatible routes, locked arguments, target isolation, ownership, failed builds and verifier checks.
- Run `bun run typecheck` and `bun run validate` and verify a clean diff with `git diff --check`.
- Run `bun test tools/scripts/rust/cargo-route.spec.ts` with the opt-in local toolbox fixture to compile a disposable offline Rust crate, prove host-loadable artifacts and check engine-only publication without a pull or image rebuild.
- Run `bun test tools/scripts/rust/native.helper.spec.ts` to cover absent Cargo, invalid and valid developer overrides, warm reuse, cancellation and timeout cleanup.
- Run `bun test apps/preview/tests/preview.spec.ts` on a compatible host with Cargo absent and the managed engine prepared. Verify Preview startup, render, inspection and engine status.
- Run `bun test tools/scripts/package/native-notices.spec.ts tools/scripts/package/native-sbom.spec.ts` for metadata, source mapping, license inventory and digest parity.
- Run `bun run package` in disposable local stages with host Cargo and with the compatible toolbox. Verify the default, signing and native SDK archives, notices and SBOM.
- Run `bun test tools/scripts/rust/cargo-cache.spec.ts` for offline image generation, test-only mounts, host ownership and cleanup on failure.
- Run `bun tools/scripts/rust/parity.script.ts` through the compatible route and confirm native parity and no unexpected host writes.
- Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` to cover the existing build recipe and the signing prerequisites.
- Run `bun run toolbox build` followed by `bun run toolbox run --offline pkg-config --modversion openssl` on the isolated qualification host. Verify OpenSSL 3 and the development headers in the existing image.
- Run `YAMPDF_TOOLCHAIN=toolbox bun run package:signing` and `bun run smoke:signing` in a clean local stage. Verify standard and signing archive separation, checksums, additional notices and the synthetic signing consumer.
- Run `bun run validate` to retain the repository policy and packaging checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":2569000,"agent":"gpt-6.3-astra","at":"2026-12-29T16:25:02.022Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-a1b6efa1-all/rust-toolbox-fallback","wallMs":17659000}
