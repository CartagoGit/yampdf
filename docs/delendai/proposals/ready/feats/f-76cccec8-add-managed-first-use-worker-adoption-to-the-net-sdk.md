---
id: f-76cccec8
title: "Add managed first-use worker adoption to the .NET SDK"
kind: feat
status: ready
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T20:52:43.736Z
---

# f-76cccec8 — Add managed first-use worker adoption to the .NET SDK

## goal

Make the existing YamPdf .NET package an ordinary installed consumer by lazily selecting one verified worker asset from the shared release manifest, downloading it into an owned per-user cache on first HTML render, and proving cold and disconnected warm rendering without a worker override.

## why

The NuGet publication draft identifies the missing prerequisite: the current .NET constructor requires a caller-provided or package-adjacent worker, while the shared native contract already defines the admitted worker manifest and managed browser policy. This prerequisite must be isolated from publisher/OIDC work and reuse canonical manifest, worker admission and cache/lock semantics.

## non-goals

- No NuGet upload, OIDC/login, registry access, workflow dispatch, account/settings change or secret/environment inspection.
- No second worker manifest, handwritten platform allowlist, host install, global CLI dependency, shell command construction, worker/engine override in the default proof, or change to explicit caller worker compatibility.
- No release-version edits, public support claim, or canonical delivery in this held unit.

## slices

- global_gate: none

### S1 — Implement shared-manifest managed worker resolution in the existing .NET package
- **Status**: pending
- **Files**: `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `product/yampdf/bindings/dotnet/src/README.md`, `new:product/yampdf/bindings/dotnet/src/WorkerProvisionService.cs`, `new:product/yampdf/bindings/dotnet/src/worker-assets.json`, `new:product/yampdf/bindings/dotnet/tests/WorkerProvisionServiceTests.cs`, `new:tools/scripts/package/dotnet-default-proof.script.ts`, `new:tools/scripts/package/dotnet-default-proof.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse libs/native/worker-assets.service.ts schema and admitted published worker manifest/receipts used by other SDKs; do not duplicate target URLs, versions or hashes. Keep import, construction, capabilities, merge, inspect, PDF-only and explicit worker-path use inert/compatible. On the first valid HTML render only, select the runtime identifier from the canonical manifest, fetch exactly one admitted asset with bounded HTTPS/size/redirect handling, verify bytes before activation, and place it under an owner-private per-user cache with lock, atomic activation, symlink/reparse rejection and crash-safe cleanup. Preserve YAMPDF_WORKER explicit precedence. Offline cold start fails with the existing typed engine-unavailable contract; a verified warm cache works without network. Do not execute shell strings; use fixed executable argv and existing process lifecycle. Keep native managed browser policy separate but use established cache/ownership conventions.
- acceptance:
  - "Run `bun test tools/scripts/package/dotnet-default-proof.spec.ts --bail`, `bun run typecheck`, and `bun run validate`; tests cover exact manifest identity/source/revision/bytes/hash, unsupported RID, denied/foreign/symlink cache paths, concurrent activation, corrupt/partial cache, offline cold failure, warm offline success, explicit override precedence, inert import and no download for PDF-only/inspect/merge."
  - "Build the actual nupkg and run an ordinary fresh `dotnet add package` consumer in the single toolbox on a supported .NET runtime: no YAMPDF_WORKER or engine override, cold managed HTML render produces A5/text/qpdf evidence and a verified cache record, then a physically disconnected warm render succeeds and cleanup leaves no orphan. Record exact package/source/manifest/worker/PDF identities; do not publish."

## acceptance

- Run `bun test tools/scripts/package/dotnet-default-proof.spec.ts --bail`, `bun run typecheck`, and `bun run validate`; tests cover exact manifest identity/source/revision/bytes/hash, unsupported RID, denied/foreign/symlink cache paths, concurrent activation, corrupt/partial cache, offline cold failure, warm offline success, explicit override precedence, inert import and no download for PDF-only/inspect/merge.
- Build the actual nupkg and run an ordinary fresh `dotnet add package` consumer in the single toolbox on a supported .NET runtime: no YAMPDF_WORKER or engine override, cold managed HTML render produces A5/text/qpdf evidence and a verified cache record, then a physically disconnected warm render succeeds and cleanup leaves no orphan. Record exact package/source/manifest/worker/PDF identities; do not publish.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T20:53:03.579Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-76cccec8-all/work"}
