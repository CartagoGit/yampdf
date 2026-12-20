---
id: f-fcf0fad7
title: "Distribute the C ABI to C and C++ through Conan Center and vcpkg"
kind: feat
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:19:11.893Z
---

# f-fcf0fad7 — Distribute the C ABI to C and C++ through Conan Center and vcpkg

## goal

Provide documented, reproducible C and C++ packages through the public community package managers, backed by the same Rust core and C ABI.

## why

C binding metadata and yampdf.h exist, and native archive packaging provides a Linux C ABI library, but no Conan recipe, vcpkg port or exported CMake package was found. The owner asks to finish current languages before expanding.

## non-goals

- No duplicate C++ PDF core, independent product repository or misleading public support before public registries accept recipes.
- No external community pull request or registry write until the exact tested recipes and release are approved for submission.

## slices

- global_gate: none

### S1 — Package one C ABI with an exported CMake target and real C/C++ consumers
- **Status**: pending
- **Files**: `new:product/yampdf/bindings/c/CMakeLists.txt`, `new:product/yampdf/bindings/c/cmake/YamPdfConfig.cmake.in`, `new:product/yampdf/bindings/c/cmake/VerifyNative.cmake`, `new:product/yampdf/bindings/c/conanfile.py`, `new:product/yampdf/bindings/c/ports/yampdf/vcpkg.json`, `new:product/yampdf/bindings/c/ports/yampdf/portfile.cmake`, `new:product/yampdf/bindings/c/tests/CMakeLists.txt`, `new:product/yampdf/bindings/c/tests/consumer.c`, `new:product/yampdf/bindings/c/tests/consumer.cpp`, `new:product/yampdf/bindings/c/README.md`, `releases/distribution.json`
- **Gate**: type
- **Decisions**: CMake exports one relocatable shared C ABI package and exact core version. Native source build fallback supports local recipe qualification. Preferred public path consumes immutable certified per-target native C ABI archives; CMake archive assembly verifies exact existing library file digest and Windows import-library digest at configure and install, consuming the same already compiled Rust core. Canonical additional channels inherit core tag and version. Community recipe submissions require accepted PRs and public consumer proof. No claims of unsupported targets.
- acceptance:
  - "Run `conan create` followed by a clean CMake C and C++ consumer installation, build and actual A5 PDF render, qpdf/text/ownership cleanup; run `vcpkg install yampdf` via the local overlay port and independent CMake consumer before submission."
  - "After reviewed community PRs are accepted, run ordinary `conan install --requires=yampdf/VERSION` and `vcpkg install yampdf` in separate clean dedicated toolbox-derived containers, resolving actual public registry recipes and exact artifacts; compile C and C++ consumers, produce real PDFs and record integrity and cleanup. Keep proposal open until public registry proof passes."
  - "Run `bun run validate` and document exact tested platforms and release identities."

### S2 — Assemble certified per-target C ABI release archives and mechanically link core versions
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `.github/workflows/worker-artifacts.yml`, `new:.github/workflows/publish-c-abi-artifacts.yml`, `new:tools/scripts/package/c-abi-artifacts.script.ts`, `new:tools/scripts/package/c-abi-artifacts.spec.ts`, `new:libs/native/c-abi-assets.service.ts`, `releases/components.json`, `tools/scripts/release/engine/prepare.script.ts`, `product/yampdf/bindings/c/ports/yampdf/vcpkg.json`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: Use the certified worker build matrix and already compiled Rust core for the five managed-browser targets, generate a relocatable shared C ABI package with the same CMake installer from S1, include header/license/third-party notices and exact core/project tags, promotion SHA, target, toolchain, SHA-256/SHA-512 and lengths in a canonical archive manifest. Verify the archive and import-library digests and run real C/C++ render on each qualified target before publication. Link C packaging inputs to the core component and derive vcpkg version metadata mechanically from its version. Create a dedicated least-privilege GitHub Release attachment workflow, guarded by exact core and project annotated tags and certified main promotion, rejecting conflicting assets and preserving matching retries. Amend PROJECT-POLICY narrowly to permit only matching C ABI assets when explicitly authorized by the owner; do not attach or publish during implementation. No registry writes.
- acceptance:
  - "Run `bun test tools/scripts/package/c-abi-artifacts.spec.ts` with wrong target, incorrect digest/length, wrong core/project tag and immutable asset conflict fixtures; run `bun run validate`."
  - "Run the hosted certified matrix in rehearsal mode, assemble and test C/C++ installed native archives with actual PDF geometry/text, qpdf and cleanup; retain exact receipts and no release uploads during rehearsal."
  - "Run the release preparation tests and verify core version, generated vcpkg metadata and project/core tag linkage are mechanical and repeatable."

### S3 — Qualify public Conan Center and vcpkg recipes in isolated consumer containers
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `docker/toolbox/Dockerfile`, `product/yampdf/bindings/c/conanfile.py`, `product/yampdf/bindings/c/ports/yampdf/portfile.cmake`, `product/yampdf/bindings/c/README.md`, `new:tools/scripts/package/c-native-consumer-proof.script.ts`
- **Gate**: type
- **Decisions**: Pin CMake, C++ compiler, Conan 2 and vcpkg tools in the existing single cumulative toolbox, with integrity checks and no host install. Conan Center policy generally requires builds from immutable source; adapt the local recipe to checksum-locked source and Conan CI binaries. For vcpkg prefer certified per-target prebuilt C ABI archive if registry maintainers accept; otherwise use the same immutable source fallback. Submit community recipe pull requests only with authorization and from the certified release. Use clean dedicated consumers with standard public registry resolution, compile the C and C++ examples, verify exact core version/registry identity, real PDF geometry/text and process cleanup, and record channel-qualified receipts. Local overlay/package proofs are necessary but are not public distribution evidence.
- acceptance:
  - "Run `conan create` and `vcpkg install yampdf` with author-controlled local recipe and overlay, then repeat against accepted community registries in isolated containers and compare resolved versions and native ABI."
  - "Run `bun run validate` and the real public installed C/C++ consumer proof, including PDF geometry, text, qpdf, runtime cleanup and receipt."
  - "Document public channels and exact tested operating systems; leave this slice pending while community PRs are unaccepted or public installations are unavailable."

## acceptance

- Run `conan create` followed by a clean CMake C and C++ consumer installation, build and actual A5 PDF render, qpdf/text/ownership cleanup; run `vcpkg install yampdf` via the local overlay port and independent CMake consumer before submission.
- After reviewed community PRs are accepted, run ordinary `conan install --requires=yampdf/VERSION` and `vcpkg install yampdf` in separate clean dedicated toolbox-derived containers, resolving actual public registry recipes and exact artifacts; compile C and C++ consumers, produce real PDFs and record integrity and cleanup. Keep proposal open until public registry proof passes.
- Run `bun run validate` and document exact tested platforms and release identities.
- Run `bun test tools/scripts/package/c-abi-artifacts.spec.ts` with wrong target, incorrect digest/length, wrong core/project tag and immutable asset conflict fixtures; run `bun run validate`.
- Run the hosted certified matrix in rehearsal mode, assemble and test C/C++ installed native archives with actual PDF geometry/text, qpdf and cleanup; retain exact receipts and no release uploads during rehearsal.
- Run the release preparation tests and verify core version, generated vcpkg metadata and project/core tag linkage are mechanical and repeatable.
- Run `conan create` and `vcpkg install yampdf` with author-controlled local recipe and overlay, then repeat against accepted community registries in isolated containers and compare resolved versions and native ABI.
- Run `bun run validate` and the real public installed C/C++ consumer proof, including PDF geometry, text, qpdf, runtime cleanup and receipt.
- Document public channels and exact tested operating systems; leave this slice pending while community PRs are unaccepted or public installations are unavailable.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T22:19:22.861Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-fcf0fad7-all-G2/c-cpp-package"}
