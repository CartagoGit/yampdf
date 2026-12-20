---
id: x-268a4d43
title: "Resolve Windows native file-merge receipts as Java destination paths"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T07:40:44.178Z
shipped-in:
  - "1b4d2ed7a3fe6f92218da605fe5fbb6debe9e860"
---

# x-268a4d43 — Resolve Windows native file-merge receipts as Java destination paths

## goal

Return the actual atomically published destination as a Java Path on Windows for both older and current native worker receipts.

## why

Hosted native-consumer run 50596851798 at 4ea67abe failed on Windows JDK17 after a successful native merge because Rust canonicalizes a destination to a verbatim Windows path and JDK Path.of rejects the prefix. All four Linux/macOS consumer jobs passed. The core receipt is already used by other bindings and exact Rust contract tests, so adapt the native string at the Java NIO boundary without changing that contract. A path must retain the actual destination identity, including absolute drive/UNC and long paths, and must not silently reinterpret unsafe device namespaces or invalid components.

## non-goals

- Do not alter Rust receipt serialization, other SDK APIs, or Windows filesystem access semantics.
- Do not declare actual Windows certification before the exact hosted test passes.

## slices

- global_gate: none

### S1 — Adapt and verify native Windows destination receipt identity
- **Status**: done
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/test/java/io/yampdf/YamPdfClientTest.java`
- **Gate**: e2e
- **Decisions**: Preserve ordinary paths and exact worker JSON validation. On Windows only, support verbatim drive and UNC paths by comparing the losslessly decoded conventional absolute path with the requested output's real path; reject device, unsupported/malformed namespace or ambiguous component and identity mismatch as IO_ERROR. Keep long paths untruncated and let Java NIO do filesystem resolution. Expose a package-private pure conversion helper only as necessary to independently exercise Windows shape regressions even on Linux; do not broaden public snapshot. The installed real Windows Java smoke must return a destination equivalent by Files.isSameFile.
- acceptance:
  - "Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` with pinned native worker and engine, verifying supported drive/UNC, ordinary path preservation, unsupported namespace, malformed and ambiguous verbatim components, long path string and actual merge destination identity."
  - "Run `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` on Java JDK17 or newer with pinned Jackson and worker, including Windows hosted native-consumer exact delivered revision; do not claim Windows pass until the hosted smoke passes."
  - "Run `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check`, `bun run typecheck`, and `bun run validate`."
- ledger: {"activeMs":57624,"agent":"gpt-6.2-sol","at":"2026-12-20T07:46:23.624Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-268a4d43-S1/resolve-windows-native-file-merge-receipts-as","wallMs":57624}
- shipped-in: `1b4d2ed7a3fe`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 1b4d2ed7a3fe, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) source Java SDK smoke passed with pinned worker/engine, including drive/UNC preservation, rejected namespaces/components, long-path fixture and destination ide… (2) hosted native-consumer run 50598171455 passed all five jobs; Windows JDK17 installed smoke reported Java installed worker smoke: ALL PASS (3) sdk-api-snapshot --check, bun run typecheck and bun run validate all exited 0 — Independent Luna review: exact delivered source and hosted Windows evidence verified; no further defects found.

## acceptance

- Run `bun tools/scripts/package/java-sdk-smoke.script.ts --source` with pinned native worker and engine, verifying supported drive/UNC, ordinary path preservation, unsupported namespace, malformed and ambiguous verbatim components, long path string and actual merge destination identity.
- Run `bun tools/scripts/package/java-sdk-smoke.script.ts --installed` on Java JDK17 or newer with pinned Jackson and worker, including Windows hosted native-consumer exact delivered revision; do not claim Windows pass until the hosted smoke passes.
- Run `bun tools/scripts/release/engine/sdk-api-snapshot.script.ts --check`, `bun run typecheck`, and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T07:40:51.359Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-268a4d43-all/work"}
