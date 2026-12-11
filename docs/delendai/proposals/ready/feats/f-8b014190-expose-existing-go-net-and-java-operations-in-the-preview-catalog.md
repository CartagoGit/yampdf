---
id: f-8b014190
title: "Expose existing Go, .NET and Java operations in the Preview catalog"
kind: feat
status: ready
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:32:02.461Z
---

# f-8b014190 — Expose existing Go, .NET and Java operations in the Preview catalog

## goal

Make the SDK example panel discover verified local PDF operations from each package's authoritative descriptor.

## why

Go and .NET already implement file-backed merge, inspect and save. Java already implements inspect. The three descriptors only advertised byte-based merge, so the Preview omitted working methods.

## non-goals

- Keep the existing SDK public signatures and the byte-based merge examples.
- Scope Java examples to its existing operations.

## slices

- global_gate: none

### S1 — Map and verify installed local-worker operations
- **Status**: pending
- **Files**: `product/yampdf/bindings/go/capability.json`, `product/yampdf/bindings/dotnet/capability.json`, `product/yampdf/bindings/java/capability.json`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/sdk-truth.spec.ts`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Derive operation availability from the package exports and compiled descriptors. Generate examples using the existing local-worker classes and preserve exact source copy. Use the already-installed SDKs to prove each newly advertised operation's output.
- acceptance:
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts libs/capabilities/sdk-operation-examples.service.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves descriptor exports, result kinds, known method source coverage and unchanged merge-bytes behavior."
  - "`bun test apps/preview/tests/capabilities.spec.ts --timeout 60000 --bail` verifies the operation selector and exact copied examples at 1440 and 390 CSS pixels."
  - "Offline extracted SDK examples compile and run for Go and .NET file-backed merge, inspect and save, plus Java inspect. An independent `qpdf --check` passes on both merged and saved outputs."
  - "`bun run typecheck` and `bun run validate` exit zero."

## acceptance

- `bun test tools/scripts/capabilities/capabilities.spec.ts libs/capabilities/sdk-operation-examples.service.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves descriptor exports, result kinds, known method source coverage and unchanged merge-bytes behavior.
- `bun test apps/preview/tests/capabilities.spec.ts --timeout 60000 --bail` verifies the operation selector and exact copied examples at 1440 and 390 CSS pixels.
- Offline extracted SDK examples compile and run for Go and .NET file-backed merge, inspect and save, plus Java inspect. An independent `qpdf --check` passes on both merged and saved outputs.
- `bun run typecheck` and `bun run validate` exit zero.
