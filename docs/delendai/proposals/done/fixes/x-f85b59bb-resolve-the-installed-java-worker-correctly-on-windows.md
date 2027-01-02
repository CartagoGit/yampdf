---
id: x-f85b59bb
title: "Resolve the installed Java worker correctly on Windows"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T19:14:32.861Z
shipped-in:
  - "014f1b50f9d0"
---

# x-f85b59bb — Resolve the installed Java worker correctly on Windows

## goal

Find the worker shipped beside the Java SDK or in YAMPDF_HOME on the supported host operating system with the same explicit override precedence.

## why

At develop df84a0ed, both default Java lookup paths require a regular, executable file named yampdf-worker before ProcessBuilder runs it. The Windows archive executable is yampdf-worker.exe. The Java default lookup therefore fails on Windows unless the caller manually passes the exact path in a constructor or YAMPDF_WORKER. The Go, PHP, Python, TypeScript and .NET bindings already account for the Windows filename. The Linux rehearsals used an explicit worker and could not exercise the missing Windows default. A network-disabled JDK 21 lookup probe on the exact staged alpha JAR, with the Windows OS name simulated and only yampdf-worker.exe in YAMPDF_HOME, produced ENGINE_UNAVAILABLE. The Linux control immediately resolved the same executable under the expected extensionless name. This tests selection only; a real Windows launch remains required.

## non-goals

- Searching PATH or downloading a worker
- Changing the Java public API, package coordinates, or explicit override behavior
- Claiming Windows support before a real installed Windows worker smoke passes

## slices

- global_gate: none

### S1 — Use the platform worker filename for both installed Java locations
- **Status**: done
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`, `product/yampdf/bindings/java/README.md`, `.github/workflows/native-consumer.yml`, `tools/scripts/package/java-sdk-smoke.script.ts`
- **Gate**: e2e
- **Decisions**: Resolve the default worker basename once in the client and reuse it for both implicit locations. Keep the existing precedence and explicit error behavior. Exercise Java 17 and a real isolated Windows worker in the native-consumer workflow using the same extracted package.
- acceptance:
  - "`bun tools/scripts/package/java-sdk-smoke.script.ts --source` passes the existing Java consumer contract and verifies default names and override precedence in the offline toolbox."
  - "`bun run validate` passes and the native Windows consumer runs the installed Java archive through default worker lookup and a real PDF operation."
- ledger: {"activeMs":186413,"agent":"gpt-6.2-sol","at":"2026-12-12T19:35:21.413Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-f85b59bb-S1/resolve-the-installed-java-worker-correctly-on","wallMs":1102413}
- shipped-in: `014f1b50f9d0`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: x-f59a4559
- review-log: requested_changes by mai-code-2-flash — S1 is not green in G11: the exact source smoke cannot start because the native worker binary is missing. The Windows CI job succeeded and validate passed.; unmet: `bun tools/scripts/package/java-sdk-smoke.script.ts --source` passes the existing Java consumer contract and verifies default names and override precedence in the offline toolbox. => Ran once in G11; it reached Java startup but failed in YamPdfClient.resolveWorker with ENGINE_UNAVAILABLE because product/yampdf/core/target/release/yampdf-worker is absent. Neither yampdf-worker nor yampdf-worker.exe exists in G11, so default names and override precedence could not execute.

## acceptance

- `bun tools/scripts/package/java-sdk-smoke.script.ts --source` passes the existing Java consumer contract and verifies default names and override precedence in the offline toolbox.
- `bun run validate` passes and the native Windows consumer runs the installed Java archive through default worker lookup and a real PDF operation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T19:14:38.615Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-f85b59bb-all/work"}
