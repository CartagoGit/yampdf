---
id: f-5c043f25
title: "Expose the YamPdf capability and SDK guide through local MCP"
kind: feat
status: done
type: proposal
track: packaging
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:57:36.403Z
shipped-in:
  - "9b00ca163271f78c7176ea91411f0cc3f8395b06"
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
- **Status**: done
- **Files**: `bun.lock`, `new:apps/yampdf-mcp/package.json`, `new:apps/yampdf-mcp/src/server.script.ts`, `new:apps/yampdf-mcp/src/catalog.service.ts`, `new:apps/yampdf-mcp/tests/mcp.spec.ts`, `libs/capabilities/capability-compiler.service.ts`
- **Gate**: e2e
- **Decisions**: Use the official stable TypeScript MCP SDK over stdio. Launch only the configured package-local worker. Serve engine-free core facts from its embedded capabilities command and binding facts from the same package descriptors that feed Preview. Accept only declared resources and catalog identifiers. Validate startup configuration and bound request size, output size and worker lifetime. Return language guidance backed by descriptors, with executable generated examples handled in S2.
- acceptance:
  - "`bun test apps/yampdf-mcp/tests/mcp.spec.ts --bail` proves official client discovery, native worker capability parity, binding descriptor parity with Preview, unknown resource and language handling, and worker timeout cleanup."
  - "`bun run typecheck` and `delendai validate` pass without provisioning the rendering engine for capability discovery."
- criterion-evidence: 1 fail apps/yampdf-mcp/tests/mcp.spec.ts @f23d8a4
- ledger: {"activeMs":483202,"agent":"gpt-6.2-sol","at":"2026-12-11T02:54:23.202Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5c043f25-S1/local-capability-stdio","wallMs":483202}
- shipped-in: `11c3d4c084f6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/yampdf-mcp/tests/mcp.spec.ts @f23d8a4
- review-log: approved by mai-code-2 — verified at 9b00ca163271, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) 3/3 MCP tests passed, including official discovery, bounded request size, and worker timeout cleanup. (2) `bun run typecheck` passed with no TypeScript errors and `delendai validate` reported PASS; this slice ran without rendering-engine provisioning. — Verified the delivering merge in the review worktree. The exact MCP test command passed 3/3 tests and typecheck plus DelendAI validation passed; the diff is within the six declared S1 files.
- review-attribution: gpt-6.2-sol from commit 9b00ca163271 names refs/heads/wip/implement/gpt-6.2-sol/f-5c043f25-S2-G2/expose-go-dotnet-local-worker-examples (9b00ca163271f78c7176ea91411f0cc3f8395b06), opened by mai-code-2

### S2 — Package the local guide and execute the same examples in external SDKs
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/yampdf-mcp/package.json`, `apps/yampdf-mcp/src/server.script.ts`, `apps/yampdf-mcp/src/catalog.service.ts`, `apps/yampdf-mcp/tests/mcp.spec.ts`, `new:apps/yampdf-mcp/README.md`, `apps/preview/src/client/sdk-source.registry.ts`, `apps/preview/tests/sdk-truth.spec.ts`, `libs/capabilities/capability-compiler.service.ts`, `new:libs/capabilities/sdk-source.registry.ts`, `tools/scripts/package/build-package.script.ts`, `new:tools/scripts/package/mcp-smoke.script.ts`, `bun.lock`, `new:apps/yampdf-mcp/tests/archive-smoke.helper.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `new:product/yampdf/bindings/ts/src/worker-frame.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/capability-catalog.model.ts`, `apps/preview/tests/capabilities.spec.ts`, `libs/capabilities/capability.model.ts`, `product/yampdf/bindings/capability.schema.json`, `new:product/yampdf/bindings/dotnet/capability.json`, `new:product/yampdf/bindings/go/capability.json`, `tools/scripts/capabilities/capabilities.spec.ts`, `tools/scripts/package/smoke-install.script.ts`
- **Gate**: e2e
- **Decisions**: Move SDK source generation behind the existing shared capability library and retain Preview as its caller. Derive published setup and entrypoint metadata from package-owned descriptors. Build the optional guide into the Linux archive without starting it or fetching an engine on install. Resolve C export evidence from the header actually shipped under include. Verify archive checksums, load only installed package files and execute a minimal generated example for each SDK labeled verified. Describe web entries as optional clients of Preview HTTP and label their separately tested use.
- acceptance:
  - "`bun test apps/preview/tests/sdk-truth.spec.ts apps/yampdf-mcp/tests/mcp.spec.ts --bail` proves Preview and MCP use the same generator and package-owned metadata."
  - "`bun tools/scripts/package/mcp-smoke.script.ts` reaches the package-local worker from a clean extracted package without touching the source checkout or network and executes every example shipped as verified against the installed SDKs."
  - "`bun tools/scripts/package/smoke-install.script.ts` proves generated Go and .NET local-worker merge examples against the extracted SDK in the network-isolated toolbox and verifies the resulting two page boxes remain ordered."
- criterion-evidence: 1 fail apps/preview/tests/sdk-truth.spec.ts @2ee8bb7
- ledger: {"activeMs":160825,"agent":"gpt-6.2-sol","at":"2026-12-11T10:51:03.825Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5c043f25-S2-G2/expose-go-dotnet-local-worker-examples","wallMs":3581825}
- shipped-in: `fefe1aeabd2d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/sdk-truth.spec.ts @2ee8bb7
- review-log: approved by mai-code-2 — verified at 9b00ca163271, validate exit 0 and tests 46/46 claimed, no recorded run cited; acceptance 3/3: (1) 15/15 tests passed across both files. (2) The MCP archive smoke passed for c, dotnet, go, java, js, php, python, and ts resources/examples. (3) The install smoke reported ALL PASS, covering the extracted archive, Node ESM/CJS, Go, Java, NuGet/.NET, checksums, and ordered merge examples. — Verified the delivering merge in the review worktree after building the slim package and provisioning the pinned engine. The exact Preview/MCP test command passed 15/15, MCP archive smoke passed all 8 language/resource examples, smoke-install reported ALL PASS, and bun run validate passed.
- review-attribution: gpt-6.2-sol from commit 9b00ca163271 names refs/heads/wip/implement/gpt-6.2-sol/f-5c043f25-S2-G2/expose-go-dotnet-local-worker-examples (9b00ca163271f78c7176ea91411f0cc3f8395b06), opened by mai-code-2

### S3 — Compile the packaged MCP TypeScript example before running it
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `apps/yampdf-mcp/tests/archive-smoke.helper.ts`
- **Gate**: bun run validate
- **Decisions**: none
- acceptance:
  - "The original TypeScript resource compiles against extracted declarations, then emits a one-page qpdf-valid PDF under Node 18 without a network in `bun run smoke:mcp`."
- review-state: delegated
- follow-up: f-9ecf38ea

## acceptance

- `bun test apps/yampdf-mcp/tests/mcp.spec.ts --bail` proves official client discovery, native worker capability parity, binding descriptor parity with Preview, unknown resource and language handling, and worker timeout cleanup.
- `bun run typecheck` and `delendai validate` pass without provisioning the rendering engine for capability discovery.
- `bun test apps/preview/tests/sdk-truth.spec.ts apps/yampdf-mcp/tests/mcp.spec.ts --bail` proves Preview and MCP use the same generator and package-owned metadata.
- `bun tools/scripts/package/mcp-smoke.script.ts` reaches the package-local worker from a clean extracted package without touching the source checkout or network and executes every example shipped as verified against the installed SDKs.
- `bun tools/scripts/package/smoke-install.script.ts` proves generated Go and .NET local-worker merge examples against the extracted SDK in the network-isolated toolbox and verifies the resulting two page boxes remain ordered.
- The original TypeScript resource compiles against extracted declarations, then emits a one-page qpdf-valid PDF under Node 18 without a network in `bun run smoke:mcp`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:57:39.034Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-5c043f25-all/mcp-capability-guide"}
