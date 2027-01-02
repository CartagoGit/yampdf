---
id: x-359d0529
title: "Verify managed SDK worker adoption from one certified release"
kind: fix
status: done
type: proposal
track: release
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T04:16:16.142Z
shipped-in:
  - "1825d05dca66268458cdac8991cf9ebbeab66343"
---

# x-359d0529 — Verify managed SDK worker adoption from one certified release

## goal

Report and advance exact worker pins for each source SDK from the common release registry with the same origin, asset and checksum validation.

## why

Live download and receipt verification found Java using core 0.15.0, Ruby 0.17.0, Go and .NET 0.17.1 and PHP 0.19.0 while npm and Python carry 0.19.8. The only local adoption command targets PHP.

## non-goals

- Do not change SDK versions, move existing pins, or publish packages in this tooling slice.

## slices

- global_gate: none

### S1 — Expose a verified adoption plan for all source manifests and safe single-SDK application
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/adopt-worker.script.ts`, `tools/scripts/release/engine/adopt-php-worker.script.ts`, `tools/scripts/release/engine/tests/adopt-php-worker.spec.ts`, `package.json`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse the protected release checks and configured workerManifest fields. Keep the existing PHP command compatible. Refuse aggregate writes, unsupported SDKs and dirty manifests.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts` to cover every managed SDK, repeated application, untrusted releases, unsupported components and local changes."
  - "Run `bun run typecheck` and `bun run validate`. Execute the all-SDK plan against a published worker release without changing the source checkout."
- shipped-in: `1825d05dca66`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 1825d05dca66, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) The focused Bun suite passed 3 tests and 52 assertions, covering repeated application, every managed SDK, untrusted releases and dirty manifests. (2) Bun typecheck passed with no diagnostics and validate passed; the read-only all-SDK plan verified the v0.74.0 published assets and reported PHP, Go, dotnet, Ja… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: 52 assertions, all-SDK plan and legacy PHP plan against public v0.74.0, typecheck and validate passed
- review-attribution: gpt-6.3-astra from commit 1825d05dca66 names refs/heads/wip/create/gpt-6.3-astra/x-359d0529-all/worker-adoption (1825d05dca66268458cdac8991cf9ebbeab66343), opened by mai-code-2-flash

## acceptance

- Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts` to cover every managed SDK, repeated application, untrusted releases, unsupported components and local changes.
- Run `bun run typecheck` and `bun run validate`. Execute the all-SDK plan against a published worker release without changing the source checkout.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2027-01-02T04:16:26.019Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-359d0529-all/worker-adoption"}
