---
id: f-12fd78c1
title: "Expose verified Go and .NET rendering examples in MCP"
kind: feat
status: ready
type: proposal
track: bindings
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:20:52.880Z
---

# f-12fd78c1 — Expose verified Go and .NET rendering examples in MCP

## goal

Let local MCP consumers discover and run real HTML and CSS rendering examples using the installed Go and .NET SDKs and native worker.

## why

Both SDKs already implement offline worker rendering, but their capability descriptors publish only merge and document operations. Packaged external callers in both runtimes have now been verified with a trusted managed engine.

## non-goals

- Keep source projection runtimes and Java capability exposure unchanged. The examples require a provisioned rendering engine, as existing package guidance explains.

## slices

- global_gate: none

### S1 — Generate code-only examples from the verified package methods
- **Status**: pending
- **Files**: `apps/yampdf-mcp/src/catalog.service.ts`, `apps/yampdf-mcp/src/server.script.ts`, `apps/yampdf-mcp/tests/mcp.spec.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `product/yampdf/bindings/dotnet/capability.json`, `product/yampdf/bindings/go/capability.json`
- **Gate**: e2e
- **Decisions**: Derive method names from package-owned descriptors. Preserve the existing merge code resource and add render examples only when the installed descriptors support them. Verify exported examples in independent, network-isolated external consumers.
- acceptance:
  - "`bun test libs/capabilities/sdk-operation-examples.service.spec.ts apps/yampdf-mcp/tests/mcp.spec.ts --bail` verifies current package methods, retained merge guidance and truthful source projection eligibility."
  - "`bun run package` and `bun run smoke` verify packaged MCP resources. The generated examples compile and run as external Go and .NET consumers of the native worker with the checksum-verified engine. Independent PDF inspection verifies one page, caller-local HTML text, and 123 by 77 mm CSS page geometry within the measured renderer tolerance."
  - "`bun run typecheck` and `bun run validate` exit zero."

## acceptance

- `bun test libs/capabilities/sdk-operation-examples.service.spec.ts apps/yampdf-mcp/tests/mcp.spec.ts --bail` verifies current package methods, retained merge guidance and truthful source projection eligibility.
- `bun run package` and `bun run smoke` verify packaged MCP resources. The generated examples compile and run as external Go and .NET consumers of the native worker with the checksum-verified engine. Independent PDF inspection verifies one page, caller-local HTML text, and 123 by 77 mm CSS page geometry within the measured renderer tolerance.
- `bun run typecheck` and `bun run validate` exit zero.
