---
id: x-0dbb8653
title: "Align SDK package descriptions and setup documentation with managed first-use renderer policy"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T16:09:06.825Z
shipped-in:
  - "270872b2c2c0"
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
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/README.md`, `product/yampdf/bindings/python/README.md`, `product/yampdf/bindings/go/README.md`, `product/yampdf/bindings/dotnet/src/README.md`, `product/yampdf/bindings/java/README.md`, `product/yampdf/bindings/README.md`, `docs/engine-management.md`, `docs/packaging.md`, `tools/scripts/package/build-package.script.ts`
- **Gate**: type
- **Decisions**: One minimal documentation/metadata slice after the frozen release candidate is resolved; no source behavior/API/version literals, worker pins, publication ledger or registry mutation. Reuse the existing neutral schema, native pin manifest and capability/transport catalog. Do not add a competing manually maintained runtime-policy registry or language-specific default constants. Edit canonical package metadata/README sources and the existing archive documentation generator; never patch generated dist or publish descriptions separately. Do not claim all published historical SDKs, unsupported managed targets, old independently adopted PHP workers, or local-worker clients automatically obtain everything on import. If a shared generated prose block is warranted during implementation, keep it derived from the existing schema/pin source and optional worker-adoption evidence; do not broaden into a runtime feature or UI redesign. Simple first example uses default render without engine paths only where exact installed-worker proof already qualifies it; explicit setup remains optional advanced/prewarming/offline documentation. Apply Python README wording conditionally to the selected installed worker and retain source/provenance caveats; do not imply an older published wheel or independently adopted PHP worker supports managed defaults. No runtime source, public receipt, version literal, worker adoption or capability descriptor changes. Keep engine-manager CLI provisioning distinct from render pinned/offline policies. The existing builder already imports chromeToolchain; use that canonical pin data for generated prose when naming the browser. Do not copy raw binaries into a cache or bypass activation verification. Release0.38 is now public: actual durable ordinary npm0.16.1 and PHP0.13.1 default proofs plus five native platform receipts qualify current managed first use. This does not claim older packages adopt it. The original freeze is over, but hold canonical delivery until the parent grants a separate slot. Compare preservation against the latest joined origin/develop rather than the historical author baseline. Keep generated manifest version0.16.1 from upstream unchanged; this description is a real production input and any next TS bump must come only from the normal Release Engine, never a manual version edit.
- acceptance:
  - "Run `bun test tools/scripts/package/release-metadata.spec.ts --bail`; retain archive metadata/version checks without package/browser/Cargo builds."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`; confirm declared changes remain description and documentation/prose only."
  - "Run `git diff origin/develop -- composer.json product/yampdf/bindings/php/composer.json product/yampdf/bindings/php/src/worker-assets.json releases/state.json`; PHP metadata/pin and actual public npm/PHP receipts/history/reservations must be unchanged."
  - "Run `git diff origin/develop -- product/yampdf/bindings/ts/package.json`; retain current generated version and only correct description. Inspect all SDK/archive text against canonical enginePolicy/pin targets, source/offline and explicit-legacy exceptions, optional overrides and independently adopted workers. Do not copy raw cache files or claim unsupported targets."
- shipped-in: `270872b2c2c0`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 270872b2c2c0, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 4/4: (1) Release metadata and npm README archive projection tests passed without building or running a browser or Cargo. (2) Typecheck, validate and diff whitespace check passed. The delivered delta only changed canonical description and setup prose, including generated archive prose. (3) The exact delivered diff leaves Composer root and PHP manifests, the adopted worker manifest and release ledger byte-identical. The current review unit has no … (4) The exact TypeScript package diff changes only the description. The version is unchanged. Readme checks scoped the first-use claim to managed installed targets… — Inspected all shipped setup prose against the managed engine policy and staging script. Later archive layout and runtime-constraint drift are recorded separately and do not alter the delivered renderer guidance.

## acceptance

- Run `bun test tools/scripts/package/release-metadata.spec.ts --bail`; retain archive metadata/version checks without package/browser/Cargo builds.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`; confirm declared changes remain description and documentation/prose only.
- Run `git diff origin/develop -- composer.json product/yampdf/bindings/php/composer.json product/yampdf/bindings/php/src/worker-assets.json releases/state.json`; PHP metadata/pin and actual public npm/PHP receipts/history/reservations must be unchanged.
- Run `git diff origin/develop -- product/yampdf/bindings/ts/package.json`; retain current generated version and only correct description. Inspect all SDK/archive text against canonical enginePolicy/pin targets, source/offline and explicit-legacy exceptions, optional overrides and independently adopted workers. Do not copy raw cache files or claim unsupported targets.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":798041,"agent":"gpt-6.1-sol","at":"2026-12-20T16:09:15.315Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-0dbb8653-all-G3/sdk-managed-runtime-descriptions","wallMs":14048041}
