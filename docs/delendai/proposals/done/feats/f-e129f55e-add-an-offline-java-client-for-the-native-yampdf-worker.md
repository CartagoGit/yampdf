---
id: f-e129f55e
title: "Add an offline Java client for the native YamPdf worker"
kind: feat
status: done
type: proposal
track: bindings
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T09:59:11.029Z
shipped-in:
  - "413af8bd9c279f5e9053b6c7ed4fb4d96bb810fb"
---

# f-e129f55e — Add an offline Java client for the native YamPdf worker

## goal

A Java application can install the source SDK from the slim archive and merge ordered PDF bytes or paths and inspect PDF metadata through the same local YamPdf worker.

## why

The integration plan places JVM consumers in Tier 2. A source SDK using the current framed worker protocol serves Java, Kotlin and Scala hosts through one Java API and one installed worker.

## non-goals

- Keep the first proof on Linux x64 and the installed archives. Maven Central, broader platform support, direct native interop and Preview projection are separate certification decisions.
- Keep callback execution and UI concerns outside the initial Java client.

## slices

- global_gate: none

### S1 — Build a bounded Java worker adapter with ordered merge and inspection
- **Status**: done
- **Files**: `.github/dependabot.yml`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `docs/planning/04-integrations.md`, `new:product/yampdf/bindings/java/README.md`, `new:product/yampdf/bindings/java/pom.xml`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/InlinePdfLimitsConstant.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `new:product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfException.java`, `new:product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `new:tools/scripts/package/java-sdk-smoke.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: Use one verified Linux JDK toolchain in the existing toolbox. Compile for Java 17 and certify the toolchain version explicitly. Select one pinned JSON library with recorded license and checksums. Copy the ordered input list, use an explicit configured worker or YAMPDF_WORKER and locate the package-local binary without PATH search. Use argument-safe ProcessBuilder, separate bounded output and diagnostics, one operation deadline, on-demand cleanup and shared worker contract limits. Java owns application API and process transport only.
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --source` runs real Java against the existing worker in the toolbox, merges byte and path inputs in deterministic order, verifies page boxes and covers missing worker, ordinary timeout, diagnostics and resource cleanup."
  - "`bun run validate` passes and the worker contract remains the sole source of operation field limits."
  - "`bun tools/scripts/bindings/inline-pdf-limits.script.ts --check` verifies Java shares generated worker limits. The offline source smoke verifies Java 17-targeted bytecode on the checksum-pinned JDK 21 toolbox and checks that raw worker output stays out of SDK exceptions."
  - "`bun run toolbox build` obtains the checksum-pinned Jackson Core artifact at the sole version declared in the Java POM. Weekly Dependabot checks cover the Maven package."
- ledger: {"activeMs":91222,"agent":"gpt-6.2-sol","at":"2026-12-11T12:21:26.222Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e129f55e-S1/implement-bounded-java-worker-sdk","wallMs":91222}
- shipped-in: `346a6c72376a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- review-log: approved by mai-code-2-independent-reviewer — verified at 413af8bd9c27, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) Java worker source smoke reported ALL PASS with network disabled; ordered merge, inspection, limits, diagnostics, timeout/reap and missing-worker checks passed. (2) bun run validate passed; inline limits check passed. (3) Inline limits check exited 0; Java smoke ran with JDK21 and reported Java 17-targeted source smoke pass. (4) bun run toolbox build exited 0 and the toolbox reported the JDK21/ Jackson build ready. — Independent review verified the bounded Java source SDK: the real worker smoke passed ordered merge/inspection/limits/timeouts/reap/missing-worker, inline limits and validate/toolbox build passed.
- review-attribution: gpt-6.2-sol from commit 413af8bd9c27 names refs/heads/wip/implement/gpt-6.2-sol/f-e129f55e-S3/version-java-in-shared-release-matrix (413af8bd9c279f5e9053b6c7ed4fb4d96bb810fb), opened by mai-code-2-independent-reviewer

### S2 — Package a local Java consumer and expose accurate capability guidance
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/tests/capabilities.spec.ts`, `apps/yampdf-mcp/README.md`, `apps/yampdf-mcp/tests/mcp.spec.ts`, `docs/packaging.md`, `libs/capabilities/sdk-source.registry.ts`, `new:libs/native/java-toolchain.helper.spec.ts`, `new:libs/native/java-toolchain.helper.ts`, `new:product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/java/README.md`, `new:product/yampdf/bindings/java/capability.json`, `tools/scripts/package/build-package.script.ts`, `new:tools/scripts/package/java-archive-smoke.script.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: Build the archive-local SNAPSHOT JAR and preserve the package-owned MCP descriptor. Supply validated POM values to a fixed toolbox build script through explicit variables. Git component versioning and public API checks are in S3.
- acceptance:
  - "`bun tools/scripts/package/java-archive-smoke.script.ts` builds an external Java consumer from the real extracted slim TAR with the network disabled and verifies the packaged worker merges the same expected ordered PDFs. The Java artifact remains an explicitly versioned source snapshot until S3."
  - "`bun test apps/yampdf-mcp/tests/mcp.spec.ts apps/preview/tests/capabilities.spec.ts --timeout 60000` verifies package-owned Java MCP guidance and keeps Java code examples out of Preview projection choices."
  - "`bun run typecheck`, `bun run validate`, and `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` pass with Git-only Java registration still deferred to its API snapshot in S3."
- criterion-evidence: 2 fail apps/yampdf-mcp/tests/mcp.spec.ts @87e7ee7
- criterion-evidence: 3 fail tools/scripts/release/engine/tests/release_gates.spec.ts @87e7ee7
- ledger: {"activeMs":63443,"agent":"gpt-6.2-sol","at":"2026-12-11T12:45:30.443Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e129f55e-S2/package-offline-java-sdk","wallMs":63443}
- shipped-in: `f5ce17c51bc2`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 2 fail apps/yampdf-mcp/tests/mcp.spec.ts @87e7ee7
- criterion-evidence: 3 fail tools/scripts/release/engine/tests/release_gates.spec.ts @87e7ee7
- review-log: approved by mai-code-2 — verified at 413af8bd9c27, validate exit 0 and tests 35/35 claimed, no recorded run cited; acceptance 3/3: (1) Java archive smoke PASS: external Java 17 consumer used packaged JAR 0.1.5, Jackson 3.1.9 and worker 0.9.2, ordered PDF merge passed, POM remained SNAPSHOT. (2) MCP/capabilities suite passed 8/8 tests with 88 assertions. (3) Typecheck passed, validate passed, and release_gates passed 26/26 tests with 109 assertions. — Verified external Java archive smoke, package-owned MCP/capability guidance and release gates. Java remains source/SNAPSHOT and Git-only as delivered.
- review-attribution: gpt-6.2-sol from commit 413af8bd9c27 names refs/heads/wip/implement/gpt-6.2-sol/f-e129f55e-S3/version-java-in-shared-release-matrix (413af8bd9c279f5e9053b6c7ed4fb4d96bb810fb), opened by mai-code-2

### S3 — Version the Java archive through the shared Git release engine
- **Status**: done
- **DependsOn**: [S2, S1]
- **Files**: `docs/packaging.md`, `libs/native/product-path.helper.ts`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/java/README.md`, `new:product/yampdf/bindings/java/api.snapshot.json`, `releases/compatibility.json`, `releases/components.json`, `new:tools/java/api-snapshot/ApiSnapshot.java`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/java-archive-smoke.script.ts`, `tools/scripts/package/release-metadata.service.ts`, `tools/scripts/package/release-metadata.spec.ts`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/release/engine/sdk-api-snapshot.script.ts`, `tools/scripts/release/engine/surface.analyzer.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/sdk-api-snapshot.spec.ts`
- **Gate**: e2e
- **Decisions**: Generate the public surface from compiled Java classes without executing their initializers. Reuse the manifestless Git version and API snapshot mechanisms used by Go and .NET. Leave the local Maven POM as a source snapshot until Maven publication has owner approval.
- acceptance:
  - "`bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` reproduces the checked-in Java public symbol data from the pinned offline toolbox. The snapshot reports public types, fields, methods and constructors, with overload identities and deprecation flags."
  - "`bun test tools/scripts/release/engine/tests --bail` proves Java is independently versioned through the one Git release matrix, classifies public API changes, prepares and records the Java changelog and tag idempotently and keeps registry publication empty."
  - "`bun run package` and `bun run smoke` prove the installed Java archive-local version agrees with the release ledger and that its API calls the local worker. `bun run validate` passes."
- ledger: {"activeMs":57811,"agent":"gpt-6.2-sol","at":"2026-12-11T12:49:50.811Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e129f55e-S3/version-java-in-shared-release-matrix","wallMs":57811}
- shipped-in: `7a0679251bc7`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 413af8bd9c27, validate exit 0 and tests 173/173 claimed, no recorded run cited; acceptance 3/3: (1) SDK API snapshot check passed; it rebuilt Java/.NET snapshots in the pinned toolbox and Jackson JAR 3.1.9 verified. (2) Release Engine tests passed 141/141 with 849 assertions; Java 0.1.5 is Git-only in compatibility and no registry was declared. (3) Package built slim 0.18.0 archive; smoke install and MCP passed, Java POM/ledger manifest Java 0.1.5/Core 0.9.2 and external Java merge used the local worker. … — Verified Java public API snapshot, independent Java component release gating, installed ledger version and package/MCP smoke.
- review-attribution: gpt-6.2-sol from commit 413af8bd9c27 names refs/heads/wip/implement/gpt-6.2-sol/f-e129f55e-S3/version-java-in-shared-release-matrix (413af8bd9c279f5e9053b6c7ed4fb4d96bb810fb), opened by mai-code-2

### S4 — Verify every SDK descriptor in the hosted capability catalog gate
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: Compare catalog language identities to the package-owned descriptor files and explicitly verify Java remains a local-worker merge code example. Run the existing capability suite on hosted push and promotion checks.
- acceptance:
  - "The capability spec compares the complete catalog to package-owned descriptors, checks Java mergeBytes and excludes Java from projection runtimes."
  - "The hosted PR workflow runs the capability compiler tests in its existing required gate."
- review-state: delegated
- follow-up: f-fee1cba4

### S5 — Document the verified archive-local Java SDK and MCP discovery
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `README.md`, `docs/planning/04-integrations.md`, `docs/planning/support-matrix.json`
- **Gate**: type
- **Decisions**: Describe the archive-local Java SDK with its verified Linux x64 and JDK 21 worker path and Java 17 compile target. Record the extracted-archive install evidence and link the existing local MCP discovery guide. Keep Maven Central as a planned channel.
- acceptance:
  - "The README entry links the included Java SDK and local MCP guide, and the support matrix distinguishes the Java compile target from the verified runtime."
  - "Declared repository validation passes and links resolve; the external Java archive smoke is the named evidence for ordered merge and inspection."
- review-state: delegated
- follow-up: f-14d5dcc0

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` runs real Java against the existing worker in the toolbox, merges byte and path inputs in deterministic order, verifies page boxes and covers missing worker, ordinary timeout, diagnostics and resource cleanup.
- `bun run validate` passes and the worker contract remains the sole source of operation field limits.
- `bun tools/scripts/bindings/inline-pdf-limits.script.ts --check` verifies Java shares generated worker limits. The offline source smoke verifies Java 17-targeted bytecode on the checksum-pinned JDK 21 toolbox and checks that raw worker output stays out of SDK exceptions.
- `bun run toolbox build` obtains the checksum-pinned Jackson Core artifact at the sole version declared in the Java POM. Weekly Dependabot checks cover the Maven package.
- `bun tools/scripts/package/java-archive-smoke.script.ts` builds an external Java consumer from the real extracted slim TAR with the network disabled and verifies the packaged worker merges the same expected ordered PDFs. The Java artifact remains an explicitly versioned source snapshot until S3.
- `bun test apps/yampdf-mcp/tests/mcp.spec.ts apps/preview/tests/capabilities.spec.ts --timeout 60000` verifies package-owned Java MCP guidance and keeps Java code examples out of Preview projection choices.
- `bun run typecheck`, `bun run validate`, and `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` pass with Git-only Java registration still deferred to its API snapshot in S3.
- `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check` reproduces the checked-in Java public symbol data from the pinned offline toolbox. The snapshot reports public types, fields, methods and constructors, with overload identities and deprecation flags.
- `bun test tools/scripts/release/engine/tests --bail` proves Java is independently versioned through the one Git release matrix, classifies public API changes, prepares and records the Java changelog and tag idempotently and keeps registry publication empty.
- `bun run package` and `bun run smoke` prove the installed Java archive-local version agrees with the release ledger and that its API calls the local worker. `bun run validate` passes.
- The capability spec compares the complete catalog to package-owned descriptors, checks Java mergeBytes and excludes Java from projection runtimes.
- The hosted PR workflow runs the capability compiler tests in its existing required gate.
- The README entry links the included Java SDK and local MCP guide, and the support matrix distinguishes the Java compile target from the verified runtime.
- Declared repository validation passes and links resolve; the external Java archive smoke is the named evidence for ordered merge and inspection.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T09:59:14.343Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-e129f55e-all/add-offline-java-worker-sdk"}
