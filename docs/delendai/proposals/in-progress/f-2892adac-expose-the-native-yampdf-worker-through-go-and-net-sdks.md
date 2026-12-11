---
id: f-2892adac
title: "Expose the native YamPdf worker through Go and .NET SDKs"
kind: feat
status: in-progress
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T03:07:33.284Z
---

# f-2892adac — Expose the native YamPdf worker through Go and .NET SDKs

## goal

Go and .NET projects can render, merge, inspect, and save through the same bounded native worker using standard runtime libraries and a package-local or explicitly configured worker.

## why

Go and .NET are widely deployed for local services and batch processing yet have no maintained native YamPdf adapter. The shipped framed worker and neutral job schema provide one reusable implementation. The SDKs should execute offline from installed packages and appear in the same capability guide as the existing adapters.

## non-goals

- Do not implement PDF parsing or rendering again in either SDK and do not start a hosted service.
- Do not download binaries during import, implicitly allow network access, add a second toolbox, or publish a package registry release without owner authorization.

## slices

- global_gate: none

### S1 — Implement the Go adapter over the native framed worker
- **Status**: pending
- **Files**: `new:product/yampdf/bindings/go/go.mod`, `new:product/yampdf/bindings/go/client.go`, `new:product/yampdf/bindings/go/inline_limits.go`, `new:product/yampdf/bindings/go/process_posix.go`, `new:product/yampdf/bindings/go/process_other.go`, `new:product/yampdf/bindings/go/client_test.go`, `new:product/yampdf/bindings/go/README.md`
- **Gate**: e2e
- **Decisions**: Use Go standard libraries with context deadlines, exact frame parsing, stable errors and explicit worker discovery. Generate byte request guard constants from the neutral schema when wiring the common adapter generator. Test both path and binary forms with exact ordered outputs and no hidden network or binary discovery on import.
- acceptance:
  - "`go test ./...` from product/yampdf/bindings/go runs hermetic framing tests and external native worker parity when the packaged worker is provisioned."
- ledger: {"activeMs":323507,"agent":"gpt-6.2-sol","at":"2026-12-11T04:16:55.507Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-2892adac-S1/go-native-worker-sdk","wallMs":323507}

### S2 — Implement the .NET adapter over the native framed worker
- **Status**: pending
- **Files**: `new:product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `new:product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `new:product/yampdf/bindings/dotnet/src/InlinePdfLimits.g.cs`, `new:product/yampdf/bindings/dotnet/src/README.md`, `new:product/yampdf/bindings/dotnet/smoke/Consumer.csproj`, `new:product/yampdf/bindings/dotnet/smoke/Program.cs`
- **Gate**: e2e
- **Decisions**: Use .NET 10 LTS and its built-in process/JSON APIs. Separate asynchronous cancellation and structured diagnostics from neutral business operations. Allow caller-provided binary memory without staging PDF files. Run an offline consumer fixture against the same native worker.
- acceptance:
  - "`dotnet build product/yampdf/bindings/dotnet/src/YamPdf.csproj` succeeds without warnings on .NET 10."
  - "`dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj -p:YamPdfReleaseVersion=0.1.0` creates a local package with its declared identity, licensed README and explicit version. The offline installed consumer verifies native render, ordered path and byte merge, inspect, atomic save, validation and timeout."

### S3 — Register and package both SDKs with shared compatibility evidence
- **Status**: pending
- **DependsOn**: [S1, S2]
- **Files**: `releases/components.json`, `releases/state.json`, `releases/compatibility.json`, `docs/planning/support-matrix.json`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/bindings/test-bindings.script.ts`, `new:product/yampdf/bindings/go/capability.json`, `new:product/yampdf/bindings/dotnet/capability.json`, `new:product/yampdf/bindings/go/CHANGELOG.md`, `new:product/yampdf/bindings/dotnet/CHANGELOG.md`
- **Gate**: e2e
- **Decisions**: Follow the existing Release Engine as the sole version owner and expand registry support only where necessary. Test from an extracted package with the committed shared runtime corpus, align capability metadata with actual exports, and provision maintained runtime toolchains through the existing toolbox.
- acceptance:
  - "`bun run validate` verifies consistent release and capability metadata, and the isolated installed-package test proves language parity with no source-checkout dependency or network."

## acceptance

- `go test ./...` from product/yampdf/bindings/go runs hermetic framing tests and external native worker parity when the packaged worker is provisioned.
- `dotnet build product/yampdf/bindings/dotnet/src/YamPdf.csproj` succeeds without warnings on .NET 10.
- `dotnet pack product/yampdf/bindings/dotnet/src/YamPdf.csproj -p:YamPdfReleaseVersion=0.1.0` creates a local package with its declared identity, licensed README and explicit version. The offline installed consumer verifies native render, ordered path and byte merge, inspect, atomic save, validation and timeout.
- `bun run validate` verifies consistent release and capability metadata, and the isolated installed-package test proves language parity with no source-checkout dependency or network.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T03:07:36.751Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-2892adac-all/go-dotnet-worker-sdks"}
