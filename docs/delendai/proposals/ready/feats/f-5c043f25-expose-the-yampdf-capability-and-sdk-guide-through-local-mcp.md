---
id: f-5c043f25
title: "Expose the YamPdf capability and SDK guide through local MCP"
kind: feat
status: ready
type: proposal
track: packaging
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:57:36.403Z
---

# f-5c043f25 — Expose the YamPdf capability and SDK guide through local MCP

## goal

Let agents discover the capabilities, required options and tested examples of the installed YamPdf core and bindings through an optional local stdio server.

## why

Agents currently have to infer which operation, runtime and SDK example match the installed version. YamPdf already has a neutral schema, a native worker capability catalog and package-owned descriptors. A local MCP surface can read those same sources and keep generated examples version-aware. The official MCP SDK documents local stdio, tools and resources at https://ts.sdk.modelcontextprotocol.io/v2/.

## non-goals

- No hosted endpoint, directory browsing, subprocess execution selected by a caller, signing credentials or registry publication.
- No duplicate implementation of PDF operations or manually maintained mirror of the capability catalog.

## slices

- global_gate: none

### S1 — Serve installed core and SDK capability facts over local stdio
- **Status**: pending
- **Files**: `package.json`, `bun.lock`, `new:apps/yampdf-mcp/package.json`, `new:apps/yampdf-mcp/src/server.script.ts`, `new:apps/yampdf-mcp/src/catalog.service.ts`, `new:apps/yampdf-mcp/tests/mcp.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the official stable TypeScript MCP SDK over stdio. Launch only the configured package-local worker. Serve engine-free core facts from its embedded capabilities command and binding facts from the same package descriptors that feed Preview. Accept only declared resources and catalog identifiers. Validate startup configuration and bound request size, output size and worker lifetime. Return language guidance backed by descriptors, with executable generated examples handled in S2.
- acceptance:
  - "`bun test apps/yampdf-mcp/tests/mcp.spec.ts --bail` proves official client discovery, native worker capability parity, binding descriptor parity with Preview, unknown resource and language handling, and worker timeout cleanup."
  - "`bun run typecheck` and `delendai validate` pass without provisioning the rendering engine for capability discovery."

### S2 — Prove an external agent can install and use the exact guide
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `new:apps/yampdf-mcp/README.md`, `new:tools/scripts/package/mcp-smoke.script.ts`
- **Gate**: e2e
- **Decisions**: Document a supported edition for external installation, the local stdio command and the verified worker requirement. Validate a real external-client request using a packaged candidate extracted outside the source checkout. Record language examples with the package versions they target and keep platform-specific support explicit.
- acceptance:
  - "`bun tools/scripts/package/mcp-smoke.script.ts` reaches the requested package-local worker from a clean extracted package and returns a tested SDK example without touching source checkout or network."

## acceptance

- `bun test apps/yampdf-mcp/tests/mcp.spec.ts --bail` proves official client discovery, native worker capability parity, binding descriptor parity with Preview, unknown resource and language handling, and worker timeout cleanup.
- `bun run typecheck` and `delendai validate` pass without provisioning the rendering engine for capability discovery.
- `bun tools/scripts/package/mcp-smoke.script.ts` reaches the requested package-local worker from a clean extracted package and returns a tested SDK example without touching source checkout or network.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:57:39.034Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-5c043f25-all/mcp-capability-guide"}
