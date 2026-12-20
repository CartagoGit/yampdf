---
id: d-5cf57f60
title: "Document verified C ABI/C++ SDK entry points and add a release smoke"
kind: docs
status: ready
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T12:36:35.446Z
---

# d-5cf57f60 — Document verified C ABI/C++ SDK entry points and add a release smoke

## goal

Make the shipped C ABI entry point and C++17 consumer path discoverable and independently verifiable.

## why

Current product/yampdf/bindings/README.md documents TS/Python/PHP and foreign-language bindings but not the C ABI/C++ header/library workflow. Packaging and distribution docs mention libyampdf.so/include/yampdf.h only generally. The historical acceptance requires a warning-clean C++17 compile against released artifacts and pdfinfo verification of an A5 PDF. Historical review and source provenance: {"proposalId": "d-ffa06ac5", "historicalProposalBlob": "ad9fb2307b07707291c7afd314e6dc2c5df42287", "observedCurrentCommit": "82e5732f1"}. Retain archived evidence until resolved: refs/retired/fix/gpt-6.2-sol/f-14d5dcc0-all/scope-sdk-entry-points-and-cpp. At d57d2419 binding guide still lists only TS/JS, Python and PHP at top-level, while Go/Java/.NET have actual SDK entry README paths. Header has extern C guards. Current C file summary spec compiles with cc -std=c17 against a synthetic implementation; that is no evidence for C++17 against extracted released library. No tracked cpp smoke found. Source of Preview inline example is libs/capabilities/sdk-c-source.service.ts. Current canonical 3944abe04, actual v0.36.0 release carries twelve worker assets only; no slim TAR or C++ ABI archive attached. Current exact release-dry-run workflow has no runs. Certify the same-run slim candidate first; explicitly separate downloadable asset availability from candidate proof.

## non-goals

- Do not add a new binding implementation, alter the ABI, or promise unsupported platforms.

## slices

- global_gate: none

### S1 — Document C ABI/C++ entry points and verify a consumer smoke
- **Status**: pending
- **Files**: `product/yampdf/bindings/README.md`, `docs/packaging.md`, `docs/distribution.md`, `new:tools/scripts/package/cpp-sdk-smoke.script.ts`, `tools/scripts/package/smoke-install.script.ts`
- **Gate**: e2e
- **Decisions**: Document exact released header/library locations, compiler prerequisites, link flags and support limits; use existing published artifacts and toolbox pdfinfo rather than adding dependencies. Link present SDK readmes (including Go, Java and .NET src) and canonical capability/support evidence; actual generated C inline render code must be compiled as C++17, with the exact extracted archive header/library and loader path, pin browser and preserve actual receipt. Use cc/c++ availability and existing one-toolbox policy; if compiler missing there, amend existing image with pinned/verified dependency. Do not equate synthetic C stubs or source compilation with a released C++ consumer. Keep no new C++ binding/package claim. Reuse smoke-install existing exact archive extraction and checksum pass in release/nightly. Standalone smoke accepts explicit archive SHA/verified source receipt. Never substitute arbitrary historical dist or claim candidate is released. Inline buildCSource C++17 only; file-slot generator's C realloc conversion has separate scope. Verify loader resolves extracted library, actual version matches archived core version, and independent A5 text/geometry. Coordinate any toolbox compiler requirement with target-aware proposal; host c++ and pdfinfo already present.
- acceptance:
  - "Run `bun run smoke` against the exact slim candidate; verify generated C++17 inline consumer, extracted checksums, loader, version and pinned engine; retain receipt and distinguish candidate from public release."
  - "Run `pdfinfo output.pdf` and `pdftotext output.pdf -`; require unencrypted one-page A5 geometry within 0.5mm, sentinel and no owned browser orphan in the smoke receipt."
  - "Run `bun run validate` and verify documentation links resolve."

## acceptance

- Run `bun run smoke` against the exact slim candidate; verify generated C++17 inline consumer, extracted checksums, loader, version and pinned engine; retain receipt and distinguish candidate from public release.
- Run `pdfinfo output.pdf` and `pdftotext output.pdf -`; require unencrypted one-page A5 geometry within 0.5mm, sentinel and no owned browser orphan in the smoke receipt.
- Run `bun run validate` and verify documentation links resolve.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.1-sol","at":"2026-12-20T12:36:48.292Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.1-sol/d-5cf57f60-all/cpp-extracted-consumer"}
