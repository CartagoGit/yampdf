---
id: x-16195b12
title: "Make certified Maven Central Java archives reproducible across publisher attempts"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:20:48.871Z
---

# x-16195b12 — Make certified Maven Central Java archives reproducible across publisher attempts

## goal

Build byte-identical ordinary Maven payloads from the same exact Java source so publication recovery can compare all public files without false conflicts.

## why

Java 0.3.5 reached Maven Central, but its exact retry candidate produced different JARs. The binary and sources JARs had identical entries and contents and differed only in archive timestamps; Javadoc also encoded generation dates. Public verification correctly refused the mismatched file digests.

## non-goals

- No overwrite or retag of Java 0.3.5 and no reduction of the existing exact-byte public release guarantees.
- No requirement for time-dependent signed rehearsal bundles to be byte-identical.

## slices

- global_gate: none

### S1 — Make the binary, source and Javadoc JARs independent of wall-clock packaging time
- **Status**: review
- **Files**: `product/yampdf/bindings/java/pom.xml`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Derive a deterministic archive timestamp from the certified source, configure Maven Archiver and the pinned JDK jar tool consistently, and suppress Javadoc generation timestamps under the pinned toolchain. Leave the exact public byte gate and Maven Central journal behavior intact. Use the independent Java version planner for the next eligible release.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts` with deterministic bounded source timestamps and Javadoc and package projections."
  - "Scenario: build the same Java revision twice in separate fresh toolbox candidates at different times and compare SHA-256 for the binary JAR, sources JAR, Javadoc JAR and POM. Verify both private candidates install and render, and the release plan advances Java independently."
- shipped-in: `5d2a7d5952e0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/registry-candidate.spec.ts` with deterministic bounded source timestamps and Javadoc and package projections.
- Scenario: build the same Java revision twice in separate fresh toolbox candidates at different times and compare SHA-256 for the binary JAR, sources JAR, Javadoc JAR and POM. Verify both private candidates install and render, and the release plan advances Java independently.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":518409,"agent":"gpt-6.2-sol","at":"2026-12-28T00:20:55.591Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-16195b12-all/reproducible-maven-release-archives","wallMs":518409}
