---
id: f-ac1a4ffd
title: "Expose neutral HTML render, batch and repeat in the Java SDK"
kind: feat
status: done
type: proposal
track: bindings
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T07:16:31.649Z
shipped-in:
  - "30d7bfe21f23aa96d208504b8d40de14403c00a1"
---

# f-ac1a4ffd — Expose neutral HTML render, batch and repeat in the Java SDK

## goal

Java applications can generate PDFs with the same neutral render contract and Rust worker already used by TypeScript, Python, PHP, Go and .NET.

## why

Current Java YamPdfClient exposes byte/path merge and inspect but no render method. Go and .NET already have Render/RenderAsync. Preview and MCP examples therefore cannot honestly offer Java rendering. Add the normal client entry point and preserve Java 17 compilation, one authoritative schema, stable errors and worker resolution.

## non-goals

- Do not implement PDF rendering in Java, duplicate the neutral schema, require Jackson Databind, or change existing public merge/inspect behavior.
- Do not promise a Preview Java execution lane before installed SDK proof.

## slices

- global_gate: none

### S1 — Expose neutral Java render APIs with real worker contract tests
- **Status**: done
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `tools/scripts/package/java-sdk-smoke.script.ts`, `product/yampdf/bindings/java/README.md`, `product/yampdf/bindings/java/api.snapshot.json`
- **Gate**: e2e
- **Decisions**: Provide a small consistent public render entry point, accepting neutral JSON fields with streaming Jackson Core and stamping the authoritative required contract version/operation via existing request writer. Support render, renderBatch and repeat-count only when the neutral core supports them and stable operation errors; preserve cancellation/deadline bounds and output limits. Reuse shared schema validation in Rust, avoid Java duplication. Document exact method and setup, use pinned browser and genuine installed worker in a network-isolated external Java 17-compatible consumer. If new examples require capability changes, author after API proof. Keep the conventional small fields-oriented render API and explicit neutral renderBatch/repeat entry points; use Jackson streaming to copy validated object fields while stamping required contractVersion and operation (reject malformed/duplicates/reserved mismatches rather than sending ambiguous headers), preserve neutral shared fields and batch order. PDF-returning repeat must reject native allowLargeOutput true/path receipt mode just as the TS PDF-only helper does; file-backed repeat is a separate explicit contract. Generate the Java API snapshot through existing release:sdk-api-snapshot, do not hand-edit. Reuse existing constructor and worker transport error/deadline/size handling.
- acceptance:
  - "Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source`; render real A5 HTML, two distinct ordered batch pages and repeated pages, verified dimensions/order/markers, malformed JSON/operation errors, timeout/reap and existing merge/inspect cases."
  - "Run `bun run validate` and `bun run typecheck`; Java consumer compiles with --release 17 and unchanged worker selection behavior."
  - "Run `bun run release:sdk-api-snapshot --check` after using the existing generator and verify the Java README documents all new public signatures and explicit repeat output boundaries."
- ledger: {"activeMs":362855,"agent":"gpt-6.2-sol","at":"2026-12-20T07:31:17.855Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-ac1a4ffd-S1/expose-neutral-html-render-batch-and-repeat-in","wallMs":362855}
- shipped-in: `30d7bfe21f23`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 30d7bfe21f23, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) Independent JDK21 source smoke with explicit worker SHA-256 30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505a84f94c7248641626 and verified managed Chromium lock… (2) Independent smoke compiles Java consumer with --release 17; typecheck exited 0; validate PASS. Existing worker selection behavior exercised by merge/inspect po… (3) Independent snapshot --check PASS; README and api.snapshot include render, renderBatch, renderNeutral and repeat signatures plus explicit repeat allowLargeOutp… — Independent Luna review of exact Java neutral render/batch/repeat source 30d7bfe21f23aa96d208504b8d40de14403c00a1 on canonical product 4ea67abe1016468f7be0b8ac918c946dad9b37de. No registry action; no canonical publish.

## acceptance

- Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source`; render real A5 HTML, two distinct ordered batch pages and repeated pages, verified dimensions/order/markers, malformed JSON/operation errors, timeout/reap and existing merge/inspect cases.
- Run `bun run validate` and `bun run typecheck`; Java consumer compiles with --release 17 and unchanged worker selection behavior.
- Run `bun run release:sdk-api-snapshot --check` after using the existing generator and verify the Java README documents all new public signatures and explicit repeat output boundaries.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T07:16:38.902Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-ac1a4ffd-all/work"}
