---
id: f-9b40ec09
title: "Version staged native SDK registry packages from the independent release ledger and certified worker adoption"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:58:10.396Z
---

# f-9b40ec09 — Version staged native SDK registry packages from the independent release ledger and certified worker adoption

## goal

Support Java Maven, .NET NuGet and Go module registry publication without duplicating package versions in source manifests or claiming adoption of a worker that the SDK has not actually embedded.

## why

The release engine currently rejects publishable components without mutable manifest/versionField even though Java and .NET candidate producers stage the exact ledger version, and Go versions come from module tags. Existing planner/compatibility assume the latest core version for every non-PHP component, which misstates managed SDK workers pinned to an earlier certified core release. The single source of truth must be exact independently versioned component tags, ledger and embedded certified worker manifest.

## non-goals

- No package publication or credentials, no manual edits to Java POM or .NET project release versions, no changes to existing PHP legacy adoption or normal source-manifest versioned SDKs.

## slices

- global_gate: none

### S1 — Admit explicit ledger version source and derive managed core compatibility from actual worker pin
- **Status**: review
- **Files**: `releases/components.json`, `releases/compatibility.json`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/compatibility.service.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/php-worker-adoption.service.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `new:tools/scripts/release/engine/tests/staged-managed-sdk.spec.ts`
- **Gate**: type
- **Decisions**: Explicit versionSource: ledger for staged Java/.NET and tag-versioned Go, with null mutable source manifest/versionField and exact release component tag. Validate the candidate format and actual packageManifest declared by existing distribution publisher catalog; never derive version from Java dev POM or .NET source csproj. Explicit workerManifest path relative to repository for SDKs with managed adoption, verified against canonical annotated project tag and exact core version using existing PHP release admission generalized without breaking legacy PHP. Derive compatibility exact core range (=version) and adoptedCoreVersion from embedded manifest, independently of current core release line. Reuse componentVersionAt ledger behavior and staged prepare path. Historical releases without explicit versionSource/workerManifest continue existing semantics. Enable staged registry publication only when own package candidate format, owner authority and managed worker source are independently ready. Do not write registry from this prerequisite.
- acceptance:
  - "Run bun test tools/scripts/release/engine/tests/staged-managed-sdk.spec.ts; prove ledger version despite source snapshot, invalid manifest/tag identity fails, old managed core remains pinned during unrelated core bump, actual new certified manifest updates adoption, and ordinary manifest-versioned/PHP historical behavior remains."
  - "Run `bun run typecheck` and `bun run validate`; compatibility generation and release planning/recording use one explicit staged metadata strategy, and each JVM/.NET/Go package keeps independently staged/tagged version."
- shipped-in: `7f4ad5679916`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run bun test tools/scripts/release/engine/tests/staged-managed-sdk.spec.ts; prove ledger version despite source snapshot, invalid manifest/tag identity fails, old managed core remains pinned during unrelated core bump, actual new certified manifest updates adoption, and ordinary manifest-versioned/PHP historical behavior remains.
- Run `bun run typecheck` and `bun run validate`; compatibility generation and release planning/recording use one explicit staged metadata strategy, and each JVM/.NET/Go package keeps independently staged/tagged version.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1041638,"agent":"gpt-6.2-sol","at":"2026-12-20T22:58:17.727Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-9b40ec09-all/staged-managed-registry-identity","wallMs":1041638}
