---
id: x-0dbb8653
title: "Align SDK package descriptions and setup documentation with managed first-use renderer policy"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T16:09:06.825Z
---

# x-0dbb8653 — Align SDK package descriptions and setup documentation with managed first-use renderer policy

## goal

Describe the actual simple installed-consumer path without mandatory browser-path configuration, while preserving source/offline behavior, local-worker SDK requirements and independent PHP qualification.

## why

Current installed-worker render policy supports verified managed first use on pinned targets, but registry-facing TS metadata and several canonical SDK/archive descriptions still prescribe manual browser provisioning. This creates unnecessary installation steps and contradicts the shared contract. Accuracy corrections must preserve independently adopted old workers, source/offline behavior and actual package availability.

## non-goals

- No runtime/default/policy/capability changes, worker adoption, version literals or new policy registry.
- No browser/Cargo builds or new publication/default-install claims.
- No frozen-candidate, canonical branch, registry/tag or held x13 S3 mutation.

## slices

- global_gate: none

### S1 — Correct canonical SDK setup prose and projected package metadata
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/README.md`, `product/yampdf/bindings/python/README.md`, `product/yampdf/bindings/go/README.md`, `product/yampdf/bindings/dotnet/src/README.md`, `product/yampdf/bindings/java/README.md`, `product/yampdf/bindings/README.md`, `docs/engine-management.md`, `docs/packaging.md`, `tools/scripts/package/build-package.script.ts`
- **Gate**: type
- **Decisions**: One minimal documentation/metadata slice after the frozen release candidate is resolved; no source behavior/API/version literals, worker pins, publication ledger or registry mutation. Reuse the existing neutral schema, native pin manifest and capability/transport catalog. Do not add a competing manually maintained runtime-policy registry or language-specific default constants. Edit canonical package metadata/README sources and the existing archive documentation generator; never patch generated dist or publish descriptions separately. Do not claim all published historical SDKs, unsupported managed targets, old independently adopted PHP workers, or local-worker clients automatically obtain everything on import. If a shared generated prose block is warranted during implementation, keep it derived from the existing schema/pin source and optional worker-adoption evidence; do not broaden into a runtime feature or UI redesign. Simple first example uses default render without engine paths only where exact installed-worker proof already qualifies it; explicit setup remains optional advanced/prewarming/offline documentation. Apply Python README wording conditionally to the selected installed worker and retain source/provenance caveats; do not imply an older published wheel or independently adopted PHP worker supports managed defaults. No runtime source, public receipt, version literal, worker adoption or capability descriptor changes. Keep engine-manager CLI provisioning distinct from render pinned/offline policies. The existing builder already imports chromeToolchain; use that canonical pin data for generated prose when naming the browser. Do not copy raw binaries into a cache or bypass activation verification.
- acceptance:
  - "Run `bun test tools/scripts/package/release-metadata.spec.ts --bail`; retain existing archive metadata/version checks without invoking package builds, browsers or Cargo."
  - "Run `bun run typecheck` and `bun run validate`; confirm declared changes are package description and documentation/prose only, with no worker/schema/runtime behavior changes."
  - "Run `git diff --check`; Inspect the canonical TS description, SDK setup paragraphs and archive README/THIRD-PARTY templates against enginePolicy in the neutral schema and current pin targets. Preserve offline/source exceptions, optional operator overrides, local-worker SDK requirements and no side effects on import; no raw cache copy instruction remains."
  - "Run `git diff 12ca1b01097192fb3a6a828959b90f097a528896 -- composer.json product/yampdf/bindings/php/composer.json product/yampdf/bindings/php/src/worker-assets.json releases/state.json`; Verify PHP root/nested metadata, worker manifest and publication ledger are unchanged. Preserve held x13 S3 exact0382df7650 and do not deliver this held proposal during the frozen release candidate."

## acceptance

- Run `bun test tools/scripts/package/release-metadata.spec.ts --bail`; retain existing archive metadata/version checks without invoking package builds, browsers or Cargo.
- Run `bun run typecheck` and `bun run validate`; confirm declared changes are package description and documentation/prose only, with no worker/schema/runtime behavior changes.
- Run `git diff --check`; Inspect the canonical TS description, SDK setup paragraphs and archive README/THIRD-PARTY templates against enginePolicy in the neutral schema and current pin targets. Preserve offline/source exceptions, optional operator overrides, local-worker SDK requirements and no side effects on import; no raw cache copy instruction remains.
- Run `git diff 12ca1b01097192fb3a6a828959b90f097a528896 -- composer.json product/yampdf/bindings/php/composer.json product/yampdf/bindings/php/src/worker-assets.json releases/state.json`; Verify PHP root/nested metadata, worker manifest and publication ledger are unchanged. Preserve held x13 S3 exact0382df7650 and do not deliver this held proposal during the frozen release candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.1-sol","at":"2026-12-20T16:09:15.315Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.1-sol/x-0dbb8653-all-G3/sdk-managed-runtime-descriptions"}
