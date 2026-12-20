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
- **Files**: `new:product/yampdf/bindings/c/CMakeLists.txt`, `new:product/yampdf/bindings/c/cmake/YamPdfConfig.cmake.in`, `new:product/yampdf/bindings/c/conanfile.py`, `new:product/yampdf/bindings/c/ports/yampdf/vcpkg.json`, `new:product/yampdf/bindings/c/ports/yampdf/portfile.cmake`, `new:product/yampdf/bindings/c/tests/CMakeLists.txt`, `new:product/yampdf/bindings/c/tests/consumer.c`, `new:product/yampdf/bindings/c/tests/consumer.cpp`, `new:product/yampdf/bindings/c/README.md`
- **Gate**: type
- **Decisions**: Use existing C ABI header and Rust cdylib/staticlib with one core build per target and explicit library selection required by registry conventions. Export CMake imported target yampdf::yampdf, install header and license, platform library and transitive system dependencies. Bind immutable source tag/checksum for community recipes, no source changes to historical tags. Conan Center and vcpkg receive single port per product backed by same monorepo. Use pinned package manager versions in existing single toolbox when unavailable; verify clean registry consumer containers separately, no credentials. Keep local recipe proof distinct from accepted public index proof; cross-platform acceptance must track actual evidence.
- acceptance:
  - "Run `conan create` followed by a clean CMake C and C++ consumer installation, build and actual A5 PDF render, qpdf/text/ownership cleanup; run `vcpkg install yampdf` via the local overlay port and independent CMake consumer before submission."
  - "After reviewed community PRs are accepted, run ordinary `conan install --requires=yampdf/VERSION` and `vcpkg install yampdf` in separate clean dedicated toolbox-derived containers, resolving actual public registry recipes and exact artifacts; compile C and C++ consumers, produce real PDFs and record integrity and cleanup. Keep proposal open until public registry proof passes."
  - "Run `bun run validate` and document exact tested platforms and release identities."

## acceptance

- Run `conan create` followed by a clean CMake C and C++ consumer installation, build and actual A5 PDF render, qpdf/text/ownership cleanup; run `vcpkg install yampdf` via the local overlay port and independent CMake consumer before submission.
- After reviewed community PRs are accepted, run ordinary `conan install --requires=yampdf/VERSION` and `vcpkg install yampdf` in separate clean dedicated toolbox-derived containers, resolving actual public registry recipes and exact artifacts; compile C and C++ consumers, produce real PDFs and record integrity and cleanup. Keep proposal open until public registry proof passes.
- Run `bun run validate` and document exact tested platforms and release identities.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T22:19:22.861Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-fcf0fad7-all-G2/c-cpp-package"}
