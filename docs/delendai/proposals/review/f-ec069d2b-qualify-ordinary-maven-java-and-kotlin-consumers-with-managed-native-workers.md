---
id: f-ec069d2b
title: "Qualify ordinary Maven Java and Kotlin consumers with managed native workers"
kind: feat
status: review
type: proposal
track: sdk
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:56:01.487Z
---

# f-ec069d2b — Qualify ordinary Maven Java and Kotlin consumers with managed native workers

## goal

Make the current Java SDK usable immediately after ordinary Maven or Gradle installation on supported platforms, using the single certified Rust native worker selected lazily for the consumer machine.

## why

The current Java constructor requires an explicit path or a worker beside the installed JAR and fails before a consumer can render. Maven Central is a current priority and the owner already configured its portal credentials. Java/Kotlin consumers must get the same managed default experience as npm, PHP, Python, Go and .NET.

## non-goals

- No alternate Rust engine, remote document processing, additional repository or mandatory global CLI.
- No Maven registry writes in this prerequisite. No credentials in tests, no new Docker image, no arbitrary version edits.

## slices

- global_gate: none

### S1 — Implement managed worker adoption and actual installed default proof
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerProvisionService.java`, `new:product/yampdf/bindings/java/src/main/resources/io/yampdf/worker-assets.json`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `product/yampdf/bindings/java/pom.xml`, `product/yampdf/bindings/java/README.md`, `new:tools/scripts/package/java-default-proof.script.ts`, `new:tools/scripts/package/java-default-proof.spec.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/java-sdk-smoke.script.ts`, `tools/scripts/package/compiled-sdk-examples-smoke.script.ts`, `tools/scripts/release/engine/sdk-api-snapshot.script.ts`
- **Gate**: type
- **Decisions**: Reuse the canonical certified worker manifest/adoption and existing neutral transport. Preserve explicit path, YAMPDF_WORKER, YAMPDF_HOME and adjacent native worker precedence. Constructor/import must be inert; only validated operation requesting managed execution may download. Ensure same default client supports render, repeat/batch, inspect, merge and save after provisioning. Verify manifest release identity/target/libc/architecture, absolute private per-user cache, approved HTTPS redirect host, size/digest, stable concurrent lock with bounded deadline, symlink/reparse safety, temporary cleanup, chmod before atomic activation on Unix and closed handles on Windows; warmed verified cache works with network physically disconnected, cold offline fails without network. Preserve Java 17 source compatibility and existing API/diagnostics; verify actual archive metadata and packaged resource. Use one cumulative toolbox, private isolated Maven consumer, actual ordinary package install and cold/warm A5 PDF with independent qpdf/text/digest and process cleanup, plus inspect/merge/save. Existing C ABI and SDK behavior preserved. Maven Central publication and namespace binding follow as separate owner-authorized workflow scope after private candidate proof.
- acceptance:
  - "Run the offline Java managed-worker executable fixture through java-sdk-smoke for actual platform selection, corruption, offline miss, concurrent activation, invalid inputs and unsafe cache ancestors. Run bun test tools/scripts/package/java-default-proof.spec.ts to check explicit network consent."
  - "Run bun tools/scripts/package/java-default-proof.script.ts --allow-downloads with a clean candidate Maven consumer in the existing toolbox; actual cold A5 render, inspect/merge/save and physically disconnected warm render, worker/browser digest and cleanup must pass. Record exact package/source/runtime identity."
  - "Run bun run typecheck and bun run validate; certify required Java/Kotlin supported runtime/platform lanes before public Maven promotion."
- shipped-in: `25fd32e04209`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run the offline Java managed-worker executable fixture through java-sdk-smoke for actual platform selection, corruption, offline miss, concurrent activation, invalid inputs and unsafe cache ancestors. Run bun test tools/scripts/package/java-default-proof.spec.ts to check explicit network consent.
- Run bun tools/scripts/package/java-default-proof.script.ts --allow-downloads with a clean candidate Maven consumer in the existing toolbox; actual cold A5 render, inspect/merge/save and physically disconnected warm render, worker/browser digest and cleanup must pass. Record exact package/source/runtime identity.
- Run bun run typecheck and bun run validate; certify required Java/Kotlin supported runtime/platform lanes before public Maven promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1144328,"agent":"gpt-6.2-sol","at":"2026-12-20T21:56:07.439Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-ec069d2b-all/java-managed-worker","wallMs":4121328}
