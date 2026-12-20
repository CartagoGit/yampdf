---
id: x-1575eec4
title: "Update the pinned Java Jackson Core patch and verified archive digest"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T03:35:59.857Z
---

# x-1575eec4 — Update the pinned Java Jackson Core patch and verified archive digest

## goal

Integrate Dependabot PR 66 with the exact upstream patch artifact integrity pin so Java package creation remains reproducible.

## why

PR 66 updates Jackson Core 3.1.9 to 3.1.10 but leaves the 3.1.9 SHA-256 property. Preview, docs and binding CI jobs otherwise fail package setup. Maven Central publishes a distinct SHA-256 for 3.1.10.

## non-goals

- Change the Jackson major/minor line, artifact trust policy or publish to Maven.

## slices

- global_gate: none

### S1 — Update the version and matching SHA together
- **Status**: review
- **Files**: `product/yampdf/bindings/java/pom.xml`
- **Gate**: type
- **Decisions**: Use exactly 3.1.10 and Maven Centrals official SHA-256 c1afc3d8d6407af45b1c94d251f3f2f5fa5e84326be3e51f920bdad90e9be9b0. Independently download the exact jar and compare before using it. Preserve all package gates and the declared Jackson patch-only update rule.
- acceptance:
  - "Verify the downloaded exact Maven Central archive against the official SHA-256 using `sha256sum jackson-core-3.1.10.jar`, build the project toolbox with `bun run toolbox build`, package and smoke-test the Java SDK using `bun tools/scripts/package/java-sdk-smoke.script.ts --source`; do not push to a registry."
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts --bail` and `bun run validate`, verify the Java candidate includes the exact dependency and retain the test evidence."
- ledger: {"activeMs":319767,"agent":"gpt-6.2-sol","at":"2026-12-20T03:44:22.767Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1575eec4-S1/update-the-pinned-java-jackson-core-patch-and","wallMs":319767}
- shipped-in: `f9c8f03656d7`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Verify the downloaded exact Maven Central archive against the official SHA-256 using `sha256sum jackson-core-3.1.10.jar`, build the project toolbox with `bun run toolbox build`, package and smoke-test the Java SDK using `bun tools/scripts/package/java-sdk-smoke.script.ts --source`; do not push to a registry.
- Run `bun test tools/scripts/package/registry-candidate.spec.ts --bail` and `bun run validate`, verify the Java candidate includes the exact dependency and retain the test evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T03:36:07.917Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1575eec4-all/work"}
