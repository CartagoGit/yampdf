---
id: x-de38439d
title: "Render HTML files through managed Go and .NET workers"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:48:20.000Z
---

# x-de38439d — Render HTML files through managed Go and .NET workers

## goal

Accept the neutral HTML file source with the automatically provisioned Go and .NET worker while preserving the explicit worker path and Rust source handling.

## why

On develop 9e779ea398d2e5833aa548350b0c1b5b4c463951 an isolated offline probe in both SDKs confirmed that the same htmlFile-only request reached an explicit worker and was rejected by the managed client before provisioning. The Rust worker and neutral source schema support both inline HTML and HTML files.

## non-goals

- Changing the Rust renderer, neutral schema, path resolution, provisioning policy, image evidence behavior, or registry publication.

## slices

- global_gate: none

### S1 — Keep managed HTML source preflight consistent with the neutral worker
- **Status**: review
- **Files**: `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/worker_assets_test.go`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `product/yampdf/bindings/dotnet/tests/WorkerProvisionServiceTests.cs`
- **Gate**: type
- **Decisions**: Mirror only the neutral source type and exclusivity rule before a managed operation can provision the worker. Treat explicit null as absent, as the Rust worker does. Forward the original path, baseDir and other job options for Rust to validate and handle. Keep invalid and offline cold calls free of downloads and cache writes. Preserve the explicit path and test stable diagnostics in an isolated offline cache.
- acceptance:
  - "Run `go test ./...` in the shared toolbox and the focused new Go offline source tests. Use `dotnet run --project product/yampdf/bindings/dotnet/smoke/Consumer.csproj -- --render-source` to assert the same source shape at the .NET client boundary."
  - "Run `bun run validate`, `bun run typecheck`, `git diff --check` and the existing Rust job contract tests where tooling is available. Verify the opt-in installed consumers can exercise file input without publishing anything."
- shipped-in: `cf1afab036c6`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `go test ./...` in the shared toolbox and the focused new Go offline source tests. Use `dotnet run --project product/yampdf/bindings/dotnet/smoke/Consumer.csproj -- --render-source` to assert the same source shape at the .NET client boundary.
- Run `bun run validate`, `bun run typecheck`, `git diff --check` and the existing Rust job contract tests where tooling is available. Verify the opt-in installed consumers can exercise file input without publishing anything.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:48:32.551Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-de38439d-all/go-dotnet-managed-html-file"}
