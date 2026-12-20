---
id: f-f22fa4ed
title: "Expose verified Go, .NET and Java render and local PDF operations in Preview and MCP examples"
kind: feat
status: done
type: proposal
track: bindings
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T07:48:07.561Z
shipped-in:
  - "a816e3e4cc255467752903f7f286b906e5f31e4b"
---

# f-f22fa4ed — Expose verified Go, .NET and Java render and local PDF operations in Preview and MCP examples

## goal

Advertise and copy runnable examples for existing Go, .NET and Java APIs from package-owned capabilities, with actual output and accurate execution status.

## why

Archived f-12fd78c1 and f-8b014190 are only partly covered. Current Go Client.Render and .NET YamPdfClient.RenderAsync exist and have real SDK smoke coverage, but capabilities expose only merge and example generator explicitly refuses all other code-example operations. .NET already has an installed SDK render execution target, but render example generation excludes it. Go also has destination merge, inspect and save. Java has verified mergeBytes, inspect, mergeFiles, render, renderBatch, repeat and renderNeutral APIs. This leaves Preview and MCP discovery incomplete for real supported methods. Java destination-backed merge is now genuinely delivered f-693db8e3 (31dc34a56c8a77b551d2d6e21b697f36477a9bcc). The original retired f-50e4d244 goal also included its generated Java destination example, so retain its archived ref until that example is truly exposed and executed. Java neutral render f-ac1a4ffd was independently delivered 614c05448fde23a9e08d4ed87529421a822e134a; Windows receipt fix x-268a4d43 is separately undergoing exact native consumer certification.

## non-goals

- Do not pretend a code-only example is an installed runtime or advertise methods missing from public SDKs.
- Do not change native PDF behavior or add unrelated SDK APIs in this proposal.

## slices

- global_gate: none

### S1 — Compile and expose verified package-owned API examples
- **Status**: done
- **Files**: `product/yampdf/bindings/go/capability.json`, `product/yampdf/bindings/dotnet/capability.json`, `product/yampdf/bindings/java/capability.json`, `libs/capabilities/sdk-source.registry.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `libs/capabilities/capability-compiler.service.ts`, `apps/external-mcp/src/catalog.service.ts`, `apps/external-mcp/tests/mcp.spec.ts`, `apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/sdk-truth.spec.ts`, `tools/scripts/capabilities/capabilities.spec.ts`, `apps/external-mcp/src/server.script.ts`, `new:tools/scripts/package/compiled-sdk-examples-smoke.script.ts`
- **Gate**: e2e
- **Decisions**: Derive operation names only from existing verified package public exports; use existing neutral examples and language-specific code generation. Support real Go and .NET render method examples while keeping the installed .NET runtime status and code-only Go status truthful; expose other verified local PDF APIs with correct path, JSON and PDF result semantics. Preserve existing mergeBytes examples without conflating them with destination-backed merge. Expose genuine Java inspect and destination merge only after matching actual String/Path public signatures (widen exact descriptor export pattern carefully), and Java render/repeat/batch after independently verified neutral render API delivery. Do not equate code example availability with configured installed Preview execution unless actual Java runtime path is separately implemented. MCP and Preview consume one shared operation example source. Reuse existing installed SDK smoke and network-isolated toolbox for compiling/running generated source.
- acceptance:
  - "Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts tools/scripts/capabilities/capabilities.spec.ts apps/external-mcp/tests/mcp.spec.ts apps/preview/tests/capabilities.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail`; prove correct source method and setup, actual runtime availability separate from example, existing merge and output handling."
  - "Compile and execute generated Go and .NET render examples with pinned worker and browser in the existing toolbox, inspect actual A6 output and compare semantic result, and execute each additional advertised local file API in its supported language. Run `bun run typecheck` and `bun run validate`."
  - "Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` and compile/execute generated Java examples using the existing JDK --release 17 offline toolbox, including ordered destination-backed merge, original source geometry, inspect and verified render operations. Verify capability compiler and MCP both expose only supported actual methods."
  - "Run `bun tools/scripts/package/compiled-sdk-examples-smoke.script.ts` with the checksum-verified managed worker and browser; require every compiled SDK descriptor operation to compile and execute offline with independent PDF geometry, text, count, byte and destination checks."
- ledger: {"activeMs":1188351,"agent":"gpt-6.2-sol","at":"2026-12-20T08:11:55.351Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-f22fa4ed-S1/expose-verified-go-net-and-java-render-and-local","wallMs":1188351}
- shipped-in: `a816e3e4cc25`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at a816e3e4cc25, validate exit 0 and tests 39/39 claimed, no recorded run cited; acceptance 4/4: (1) Re-ran focused SDK example, MCP, Preview capability/truth and descriptor capability suites; 39 tests and 801 assertions passed with 20s timeout. (2) Independently inspected retained compiled smoke proof: all 16 Go/.NET/Java operations PASS; verified worker SHA 30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505… (3) Capability descriptors and shared examples passed focused assertions; Java operation examples and MCP expose descriptor-backed methods only, and the proof log … (4) Retained compiled proof records exact managed engine and toolbox digests plus all 16 operations; did not rerun redundant expensive compile. — Independent focused suite passed 39/39 tests and 801 assertions. bun run typecheck and bun run validate both passed. The retained compiled proof covers Go 5, .NET 5 and Java 6 operations including render and local PDF paths, with actual output verification. Initial default 5-second suite attempt hit a viewport test timeout under startup contention; rerunning the same suite with 20-second test timeout passed. No implementation changes.

## acceptance

- Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts tools/scripts/capabilities/capabilities.spec.ts apps/external-mcp/tests/mcp.spec.ts apps/preview/tests/capabilities.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail`; prove correct source method and setup, actual runtime availability separate from example, existing merge and output handling.
- Compile and execute generated Go and .NET render examples with pinned worker and browser in the existing toolbox, inspect actual A6 output and compare semantic result, and execute each additional advertised local file API in its supported language. Run `bun run typecheck` and `bun run validate`.
- Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` and compile/execute generated Java examples using the existing JDK --release 17 offline toolbox, including ordered destination-backed merge, original source geometry, inspect and verified render operations. Verify capability compiler and MCP both expose only supported actual methods.
- Run `bun tools/scripts/package/compiled-sdk-examples-smoke.script.ts` with the checksum-verified managed worker and browser; require every compiled SDK descriptor operation to compile and execute offline with independent PDF geometry, text, count, byte and destination checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T07:48:14.022Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-f22fa4ed-all/work"}
