---
id: x-cf5971f8
title: "Adopt the verified Maven Central namespace for the Java package"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:43:18.028Z
---

# x-cf5971f8 — Adopt the verified Maven Central namespace for the Java package

## goal

Prepare the next certified Java package as io.github.cartagogit:yampdf-java using the verified Cartago publisher namespace and preserve Java consumer imports.

## why

The owner's Central Portal screenshot shows io.github.cartagogit verified. Sonatype rejected the first io.yampdf deployment with Namespace is not allowed, and the owner explicitly approved the verified coordinate.

## non-goals

- No registry writes during implementation and rehearsal.
- No Java package/import renames or signing identity changes.
- No mutation of existing Git tags, receipts or the failed historical io.yampdf deployment.

## slices

- global_gate: none

### S1 — Derive Maven layout and consumers from the exact declared coordinate
- **Status**: review
- **Files**: `product/yampdf/bindings/java/pom.xml`, `product/yampdf/bindings/java/README.md`, `releases/distribution.json`, `docs/delendai/PROJECT-POLICY.md`, `docs/distribution.md`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/package/maven-publication.service.ts`, `tools/scripts/package/maven-publication.spec.ts`, `tools/scripts/package/maven-diagnostic.script.ts`, `tools/scripts/package/maven-diagnostic.spec.ts`, `tools/scripts/package/java-default-proof.script.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `apps/docs/tests/distribution.spec.ts`, `new:libs/native/maven-coordinates.helper.ts`
- **Gate**: none
- **Decisions**: Set the POM groupId and publisher namespace to io.github.cartagogit, retaining the yampdf-java artifact ID. Derive and validate archive layout and installed coordinates from the appropriate certified package identity rather than a hardcoded group. For historical diagnostic evidence use the original source and workflow authority; preserve io.yampdf Java imports and resource paths.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts tools/scripts/package/maven-publication.spec.ts tools/scripts/package/maven-diagnostic.spec.ts apps/docs/tests/distribution.spec.ts` with historical and current coordinates plus mismatch guards, and exercise the Maven bundle and signing tests in the existing toolbox without network access."
  - "Run `bun test tools/scripts/package/registry-publication-plan.spec.ts --test-name-pattern Maven.publication.planning` for the verified namespace and the current package manifest."
  - "Run `bun run validate` and stage the exact new Maven candidate before any protected workflow publication."
- shipped-in: `36428a73c425`
- ledger: {"activeMs":292534,"agent":"gpt-6.2-sol","at":"2026-12-27T19:54:16.534Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-cf5971f8-S1/adopt-the-verified-maven-central-namespace-for","wallMs":292534}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/registry-candidate.spec.ts,tools/scripts/package/maven-publication.spec.ts,tools/scripts/package/maven-diagnostic.spec.ts,apps/docs/tests/distribution.spec.ts @2c1a37f
- criterion-evidence: 2 pass tools/scripts/package/registry-publication-plan.spec.ts @2c1a37f

## acceptance

- Run `bun test tools/scripts/package/registry-candidate.spec.ts tools/scripts/package/maven-publication.spec.ts tools/scripts/package/maven-diagnostic.spec.ts apps/docs/tests/distribution.spec.ts` with historical and current coordinates plus mismatch guards, and exercise the Maven bundle and signing tests in the existing toolbox without network access.
- Run `bun test tools/scripts/package/registry-publication-plan.spec.ts --test-name-pattern Maven.publication.planning` for the verified namespace and the current package manifest.
- Run `bun run validate` and stage the exact new Maven candidate before any protected workflow publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:43:24.530Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-cf5971f8-all/work"}
