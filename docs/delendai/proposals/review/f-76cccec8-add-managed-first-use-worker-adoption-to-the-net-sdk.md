---
id: f-76cccec8
title: "Add managed first-use worker adoption to the .NET SDK"
kind: feat
status: review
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
- **Status**: review
- **Files**: `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/src/YamPdf.csproj`, `product/yampdf/bindings/dotnet/src/README.md`, `new:product/yampdf/bindings/dotnet/src/WorkerProvisionService.cs`, `new:product/yampdf/bindings/dotnet/src/WorkerCacheSecurityService.cs`, `new:product/yampdf/bindings/dotnet/src/worker-assets.json`, `new:product/yampdf/bindings/dotnet/tests/WorkerProvisionServiceTests.cs`, `new:tools/scripts/package/dotnet-default-proof.script.ts`, `new:tools/scripts/package/dotnet-default-proof.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the shared admitted worker manifest and ownership semantics from Rust user_cache_service; require absolute cache paths, reject links/reparse objects, verify trusted ancestors and current-user-owned managed files, protect Windows DACLs, and fail closed. Every valid operation may provision the worker, PDF-only operations never provision the browser. Preserve explicit worker precedence, offline no-write failure, digest verification, exclusive lock with bounded wait and atomic activation. Keep exact private installed proof and require public proof separately.
- acceptance:
  - "Run `bun test tools/scripts/package/dotnet-default-proof.spec.ts --bail`, `bun run typecheck`, and `bun run validate`; cover exact manifest, foreign/writable ancestor and managed file denial, explicit precedence, concurrent activation, corruption, offline miss, and browser-free PDF operations."
  - "Run actual nupkg cold and disconnected warm installed consumer proof with `bun tools/scripts/package/dotnet-default-proof.script.ts`; validate exact source/package/manifest/worker/PDF evidence, inspect/merge/save and cleanup without publishing."
- ledger: {"activeMs":1470894,"agent":"gpt-6.2-sol","at":"2026-12-20T22:59:18.894Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-76cccec8-S1-G2/add-managed-first-use-worker-adoption-to-the-net","wallMs":6432894}
- shipped-in: `94c1aef75546`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/dotnet-default-proof.spec.ts --bail`, `bun run typecheck`, and `bun run validate`; cover exact manifest, foreign/writable ancestor and managed file denial, explicit precedence, concurrent activation, corruption, offline miss, and browser-free PDF operations.
- Run actual nupkg cold and disconnected warm installed consumer proof with `bun tools/scripts/package/dotnet-default-proof.script.ts`; validate exact source/package/manifest/worker/PDF evidence, inspect/merge/save and cleanup without publishing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T20:53:03.579Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-76cccec8-all/work"}
