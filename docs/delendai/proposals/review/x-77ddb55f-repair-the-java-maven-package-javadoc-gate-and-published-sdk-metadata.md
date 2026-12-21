---
id: x-77ddb55f
title: "Repair the Java Maven package Javadoc gate and published SDK metadata"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:27:53.859Z
---

# x-77ddb55f — Repair the Java Maven package Javadoc gate and published SDK metadata

## goal

Enable an independently certified, accurately described Java SDK package to pass the strict Javadoc candidate packaging gate, followed by ordinary Maven Central publication and public consumer proof.

## why

Exact Maven run 50699935163 attempt 1 failed in candidate/stage-candidate before qualification or upload: javadoc -quiet -Werror --release 17 reported eight missing @param/@return warnings in YamPdfClient render, renderBatch, repeat and renderNeutral. No candidate artifact or registry write, Central Java 0.3.2 four URLs initially 404. Historic java/v0.3.2 remains immutable; correct source and release a separately versioned Java patch. The public Java SDK package URL/description/source links also require exact language-specific metadata.

## non-goals

- No removal of -Werror, no mutation or re-upload of historical java/v0.3.2, no manual version changes, no direct registry write or unrelated runtime changes.

## slices

- global_gate: none

### S1 — Provide complete public API Javadoc and package-specific Maven metadata
- **Status**: review
- **Files**: `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/pom.xml`
- **Gate**: type
- **Decisions**: Add accurate parameter and return Javadoc for four public render methods; preserve signatures and implementations. Set the Maven SDK name/description, canonical live language distribution Pages URL and SCM Java source path and component tag relation without changing coordinates, SCM checkout URLs, source manifest placeholder, compiler floor or Jackson pin. Release Engine mechanically computes the next Java patch; no manual version bump. Reproduce the original strict Javadoc failure in the exact existing toolbox and run corrected doc generation with the same arguments, Java 17 compilation and Javadoc JAR packaging with license. Let certified release promotion build and exercise full candidate and the authorized guarded publisher in the normal sequence.
- acceptance:
  - "Run the existing toolbox Javadoc command `javadoc -quiet -Werror --release 17 -encoding UTF-8 -classpath /opt/yampdf/java/jackson-core.jar -d /tmp/javadoc <Java sources>` against exact archived 0.3.2 and corrected source. Original eight warnings and corrected zero; run `javac --release 17` and `jar --list --file /tmp/yampdf-java-javadoc.jar` to verify API pages and LICENSE."
  - "Run `python3 -c "from xml.etree import ElementTree; ElementTree.parse('product/yampdf/bindings/java/pom.xml')"` and compare POM coordinates, version placeholder, SCM clone URLs, compiler target and pinned dependency with the prior source. Verify canonical Java Pages detail responds with `curl -fI https://cartagogit.github.io/yampdf/downloads/java/`."
  - "Run `bun run release:plan --json`, `bun run validate` and `bun run typecheck`; the engine determines independent Java patch 0.3.3 if no other Java changes, prior 0.3.2 tag untouched, review passes. New certified release invokes strict candidate/package/ordinary public Maven proof under established owner authority."
- ledger: {"activeMs":199818,"agent":"gpt-6.2-sol","at":"2026-12-21T00:32:47.818Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-77ddb55f-S1/java-javadoc-metadata","wallMs":199818}
- shipped-in: `415edbfe3a42`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run the existing toolbox Javadoc command `javadoc -quiet -Werror --release 17 -encoding UTF-8 -classpath /opt/yampdf/java/jackson-core.jar -d /tmp/javadoc <Java sources>` against exact archived 0.3.2 and corrected source. Original eight warnings and corrected zero; run `javac --release 17` and `jar --list --file /tmp/yampdf-java-javadoc.jar` to verify API pages and LICENSE.
- Run `python3 -c "from xml.etree import ElementTree; ElementTree.parse('product/yampdf/bindings/java/pom.xml')"` and compare POM coordinates, version placeholder, SCM clone URLs, compiler target and pinned dependency with the prior source. Verify canonical Java Pages detail responds with `curl -fI https://cartagogit.github.io/yampdf/downloads/java/`.
- Run `bun run release:plan --json`, `bun run validate` and `bun run typecheck`; the engine determines independent Java patch 0.3.3 if no other Java changes, prior 0.3.2 tag untouched, review passes. New certified release invokes strict candidate/package/ordinary public Maven proof under established owner authority.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-21T00:28:00.992Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-77ddb55f-all/work"}
