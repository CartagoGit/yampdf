---
id: x-3f5dc87d
title: "Keep the Java dependency pins coherent and update the Maven compiler"
kind: fix
status: review
type: proposal
track: tooling
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T12:30:51.754Z
---

# x-3f5dc87d — Keep the Java dependency pins coherent and update the Maven compiler

## goal

Accept the certified Maven compiler update and maintain Jackson Core on the supported LTS line with its artifact checksum alongside its version.

## why

Dependabot PR #34 proposes an independent Maven compiler plugin update. PR #36 changes the Jackson Core version without the checksum consumed by the toolbox. Its hosted toolbox build rejects the mismatched JAR. Jackson upstream still maintains the 3.1 LTS line and the alert inventory is empty.

## non-goals

- Change the Java API or runtime compatibility.
- Modify security alert settings or advance the Java lifecycle.

## slices

- global_gate: none

### S1 — Keep Maven compile current and pin the supported Jackson Core artifact
- **Status**: pending
- **Files**: `.github/dependabot.yml`, `docker/toolbox/Dockerfile`, `product/yampdf/bindings/java/pom.xml`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: Take PR #34's exact compiler version. Keep Jackson Core 3.1.9 LTS and its current verified digest. Read both Jackson pins from the Java POM while continuing to verify the downloaded JAR in the one toolbox image. Scope the Dependabot exclusion to non-patch version updates of Jackson Core, leaving the weekly Maven scan and ordinary patch updates.
- acceptance:
  - "`mvn -B --offline clean test-compile` on Maven 3.10.1 runs compiler plugin 3.16.0 and Java 17 target in the pinned JDK 21 toolbox against its previously obtained dependency cache with network disabled."
  - "`bun run toolbox build` uses the exact POM Jackson version and digest. `bun tools/scripts/package/java-sdk-smoke.script.ts --source` exercises the existing worker with the checksum-verified JAR without a network."
  - "`bun run typecheck` and `bun run validate` pass."
- ledger: {"activeMs":43019,"agent":"gpt-6.2-sol","at":"2026-12-11T12:33:56.019Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f5dc87d-S1/update-compiler-and-pin-jackson-lts","wallMs":43019}
- shipped-in: `2f4f6035f111`

## acceptance

- `mvn -B --offline clean test-compile` on Maven 3.10.1 runs compiler plugin 3.16.0 and Java 17 target in the pinned JDK 21 toolbox against its previously obtained dependency cache with network disabled.
- `bun run toolbox build` uses the exact POM Jackson version and digest. `bun tools/scripts/package/java-sdk-smoke.script.ts --source` exercises the existing worker with the checksum-verified JAR without a network.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T12:30:56.054Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3f5dc87d-all/keep-java-dependency-pins-coherent"}
