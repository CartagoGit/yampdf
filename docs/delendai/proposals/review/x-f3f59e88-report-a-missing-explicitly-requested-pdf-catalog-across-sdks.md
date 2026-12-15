---
id: x-f3f59e88
title: "Report a missing explicitly requested PDF catalog across SDKs"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T14:45:29.378Z
---

# x-f3f59e88 — Report a missing explicitly requested PDF catalog across SDKs

## goal

Explicit inspect includeCatalog opt-in: classify a successful response without catalog as UNSUPPORTED_CAPABILITY while preserving ordinary inspection and modern catalog responses.

## why

An older compatible worker can successfully inspect a PDF while omitting its optional catalog. PHP distinguishes that result from a fulfilled opt-in, while TypeScript, Python, Go, Java and .NET can return successful basic inspection for the explicit request. An explicit opt-in needs the same typed outcome across public bindings.

## non-goals

- Change typed catalog shapes, wire framing, worker version checks or default inspection options.
- Change PHP behavior or require a catalog for ordinary inspection.

## slices

- global_gate: none

### S1 — Require catalog results only when requested
- **Status**: review
- **DependsOn**: [x-5d1a4ee8 S1]
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `new:product/yampdf/bindings/ts/test/catalog-capability.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_errors.py`, `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`
- **Gate**: none
- **Decisions**: Use the established UNSUPPORTED_CAPABILITY diagnostic only when an explicit catalog request receives an otherwise successful inspection without the object. Preserve both the default response and the worker diagnostic or transport failure in all other cases.
- acceptance:
  - "Use the actual worker transport in `bun run test:worker` and direct TS/Python targeted tests to check modern catalog, missing catalog on opt-in, and ordinary inspection against a legacy response."
  - "Run `go test ./...` in the toolbox and the existing packaged Java and .NET smokes with explicit old and modern worker binaries. Confirm typed UNSUPPORTED_CAPABILITY on opt-in and unchanged basic fields when the option is omitted."
  - "Run `bun run validate` and the existing binding typecheck."
- ledger: {"activeMs":129942,"agent":"gpt-6-luna","at":"2026-12-15T15:13:41.942Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-f3f59e88-S1/report-missing-requested-legacy-catalog","wallMs":129942}
- shipped-in: `c4716525bef1`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Use the actual worker transport in `bun run test:worker` and direct TS/Python targeted tests to check modern catalog, missing catalog on opt-in, and ordinary inspection against a legacy response.
- Run `go test ./...` in the toolbox and the existing packaged Java and .NET smokes with explicit old and modern worker binaries. Confirm typed UNSUPPORTED_CAPABILITY on opt-in and unchanged basic fields when the option is omitted.
- Run `bun run validate` and the existing binding typecheck.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T14:45:44.641Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-f3f59e88-all-G2/work"}
