---
id: f-50e4d244
title: "Expose file-backed PDF merge through the offline Java SDK"
kind: feat
status: ready
type: proposal
track: bindings
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:44:55.247Z
---

# f-50e4d244 — Expose file-backed PDF merge through the offline Java SDK

## goal

Allow Java applications to combine an ordered list of local PDFs and atomically publish the output using the shared native worker.

## why

The Java adapter can already merge paths into an in-memory PDF. File-backed output exposes the large merge capability already used by the other native-worker SDKs.

## non-goals

- Keep workers, schemas and PDF manipulation in the existing native core.
- Keep Maven Central publication and platform certification independent.

## slices

- global_gate: none

### S1 — Add ordered file-backed merge and certify Java consumer compatibility
- **Status**: pending
- **Files**: `libs/capabilities/sdk-operation-examples.service.spec.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `product/yampdf/bindings/java/README.md`, `product/yampdf/bindings/java/api.snapshot.json`, `product/yampdf/bindings/java/capability.json`, `product/yampdf/bindings/java/src/main/java/io/yampdf/InlinePdfLimitsConstant.java`, `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `tools/scripts/bindings/inline-pdf-limits.script.ts`
- **Gate**: e2e
- **Decisions**: Expose overloads with overwrite refusal by default. Keep caller-relative paths and generate Java bounds from the worker job schema. Distinguish the caller transport timeout from the native job deadline. Validate the worker result through the existing bounded transport. Derive the capability listing from the public API rather than adding a second example source.
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --source` runs offline with Java 17-targeted bytecode. It verifies caller-relative inputs and output, stable order from a linked list, distinct page geometry, byte-preserving overwrite refusal, explicit replacement, invalid paths/deadlines, and transport timeout cleanup."
  - "`bun tools/scripts/bindings/inline-pdf-limits.script.ts --check` and `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` reproduce the generated limits and exported Java overloads."
  - "`bun test libs/capabilities/sdk-operation-examples.service.spec.ts tools/scripts/capabilities/capabilities.spec.ts --bail` verifies Java file-backed example export, byte-based merge and inspect; compile and execute the generated Example.java with the Java 17 compile target and verify its two ordered pages independently."
  - "`bun run typecheck` and `bun run validate` pass."

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` runs offline with Java 17-targeted bytecode. It verifies caller-relative inputs and output, stable order from a linked list, distinct page geometry, byte-preserving overwrite refusal, explicit replacement, invalid paths/deadlines, and transport timeout cleanup.
- `bun tools/scripts/bindings/inline-pdf-limits.script.ts --check` and `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` reproduce the generated limits and exported Java overloads.
- `bun test libs/capabilities/sdk-operation-examples.service.spec.ts tools/scripts/capabilities/capabilities.spec.ts --bail` verifies Java file-backed example export, byte-based merge and inspect; compile and execute the generated Example.java with the Java 17 compile target and verify its two ordered pages independently.
- `bun run typecheck` and `bun run validate` pass.
