---
id: d-ffa06ac5
title: "List verified SDK entry points and explain C++ ABI use"
kind: docs
status: ready
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:12:19.787Z
---

# d-ffa06ac5 — List verified SDK entry points and explain C++ ABI use

## goal

Make each supported SDK and the shared native ABI discoverable from the binding guide.

## why

The first binding table lists only Node, Python and PHP after the Go, .NET and Java SDK onboarding. The extracted Linux x64 package was also exercised with a C++17 consumer using the public C header and the Preview's inline C example.

## non-goals

- Keep runtime support in the existing support matrix, and describe C++ through the existing C ABI.

## slices

- global_gate: none

### S1 — Link each SDK quick start and show proven C++ compilation
- **Status**: pending
- **Files**: `product/yampdf/bindings/README.md`
- **Gate**: e2e
- **Decisions**: Point the binding guide to each SDK's own entry point and the canonical support matrix. Show the compile/run command for the extracted Linux x64 header and library using the existing C example. Keep the package and API surface unchanged.
- acceptance:
  - "`bun run validate` passes and the guide links only present SDK entry points and support docs."
  - "`c++ -std=c++17 -Wall -Wextra -Werror` compiles the Preview inline C example against the released header and library, and `pdfinfo output.pdf` reports one actual A5 page."

## acceptance

- `bun run validate` passes and the guide links only present SDK entry points and support docs.
- `c++ -std=c++17 -Wall -Wextra -Werror` compiles the Preview inline C example against the released header and library, and `pdfinfo output.pdf` reports one actual A5 page.
