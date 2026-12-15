---
id: x-0b5a9fda
title: "Expose the bounded PDF catalog through Java inspection"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T08:43:42.263Z
---

# x-0b5a9fda — Expose the bounded PDF catalog through Java inspection

## goal

Let Java callers request the existing bounded inspect catalog through the same neutral worker request while preserving the original inspect overload and JSON result shape.

## why

TypeScript, Python, PHP, Go and .NET can send the optional includeCatalog flag. The Java public API builds the inspect request internally and currently provides no opt-in. The core already writes and bounds the result.

## non-goals

- Add a Java parser for PDF catalog data.
- Change the default inspect result, worker contract, Java runtime floor, or build dependencies.

## slices

- global_gate: none

### S1 — Add a backward-compatible Java catalog opt-in and external consumer proof
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `product/yampdf/bindings/java/README.md`
- **Gate**: none
- **Decisions**: Expose an overload taking the explicit boolean opt-in. Delegate the existing overload to it and omit the flag in the false case. Preserve the Java SDK's neutral JSON return type.
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --source` uses the real worker and an offline toolbox to verify exact default keys, explicit false compatibility and opt-in metadata plus a resolved page-one bookmark using the compiled Java consumer JAR."
  - "`delendai validate` passes with the existing Java release runtime floor, neutral schema and generated worker contract intact."
- ledger: {"activeMs":42678,"agent":"gpt-6-luna","at":"2026-12-15T08:49:27.678Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-0b5a9fda-S1/java-catalog-opt-in","wallMs":42678}
- shipped-in: `e7a2a2187235`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` uses the real worker and an offline toolbox to verify exact default keys, explicit false compatibility and opt-in metadata plus a resolved page-one bookmark using the compiled Java consumer JAR.
- `delendai validate` passes with the existing Java release runtime floor, neutral schema and generated worker contract intact.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T08:43:50.369Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-0b5a9fda-all-G2/java-catalog-opt-in"}
