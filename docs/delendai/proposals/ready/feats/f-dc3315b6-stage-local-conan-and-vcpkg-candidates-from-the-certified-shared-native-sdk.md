---
id: f-dc3315b6
title: "Stage local Conan and vcpkg candidates from the certified shared native SDK"
kind: feat
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:17:55.128Z
---

# f-dc3315b6 — Stage local Conan and vcpkg candidates from the certified shared native SDK

## goal

Recover the local C and C++ package recipes and C++ ownership proof on the existing Linux x64 glibc SDK.

## why

The retired package proposal predates the shared native archive. Its Rust rebuild, duplicate CMake target and fixed vcpkg version would bypass the verified release.

## non-goals

- No publication or registry permissions, registry support claims, platform expansion, changes to release automation or separate native build.

## slices

- global_gate: none

### S1 — Stage both local recipes from the recorded native archive and exercise independent C and C++ consumers
- **Status**: pending
- **Files**: `new:product/yampdf/bindings/c/README.md`, `new:product/yampdf/bindings/c/conanfile.py.in`, `new:product/yampdf/bindings/c/portfile.cmake`, `new:product/yampdf/bindings/c/install.cmake.in`, `new:tools/scripts/package/native-sdk-candidates.script.ts`, `new:tools/scripts/package/native-sdk-candidates.spec.ts`, `product/yampdf/core/tests/fixtures/native-sdk/CMakeLists.txt`, `new:product/yampdf/core/tests/fixtures/native-sdk/render.cpp`, `tools/scripts/package/native-sdk-consumer.script.ts`
- **Gate**: type
- **Decisions**: Keep the canonical YamPdf::YamPdf CMake package, shared ABI and verified ledger identity. Stage recipes locally, use one digest-pinned prebuilt archive and adapt C++11 RAII ownership into the isolated SDK proof. Keep historical proposal in Git history only.
- acceptance:
  - "Run `bun test tools/scripts/package/native-sdk-candidates.spec.ts tools/scripts/package/native-sdk-release.spec.ts` to cover version and digest verification and candidate staging."
  - "Run `bun tools/scripts/package/native-sdk-consumer.script.ts` with the installed verified SDK for C99 and C++11 PDF, cleanup and offline checks. Exercise local recipe installation logic in the toolbox and explicitly record any untested package manager paths."
  - "Run `bun run typecheck` and `delendai validate` for the integrated recovery."

## acceptance

- Run `bun test tools/scripts/package/native-sdk-candidates.spec.ts tools/scripts/package/native-sdk-release.spec.ts` to cover version and digest verification and candidate staging.
- Run `bun tools/scripts/package/native-sdk-consumer.script.ts` with the installed verified SDK for C99 and C++11 PDF, cleanup and offline checks. Exercise local recipe installation logic in the toolbox and explicitly record any untested package manager paths.
- Run `bun run typecheck` and `delendai validate` for the integrated recovery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T16:18:14.490Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/f-dc3315b6-all/native-package-consumers"}
