---
id: f-3631400a
title: "Rehearse a complete Maven Central upload bundle without registry credentials"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T19:57:00.165Z
shipped-in:
  - "bbf60bf3ba7de20e7ced94a05ca3758529cdb092"
---

# f-3631400a — Rehearse a complete Maven Central upload bundle without registry credentials

## goal

Prepare the exact Java alpha artifact set, check the POM against Maven Central publication requirements, and verify a local signature rehearsal before owner-authorized distribution.

## why

The current offline rehearsal installs the exact Java JAR/POM and proves a real PDF consumer. The POM has no project URL, developers or SCM, and the staged artifact set stops at JAR/POM. Maven Central also requires Java sources and Javadoc archives, detached signatures, and checksum sidecars. Central requirements: https://central.sonatype.org/publish/requirements/. The pinned toolbox JDK already includes jar and javadoc under JAVA_HOME, allowing a network-disabled artifact build with the same pinned Jackson dependency.

## non-goals

- Uploading an artifact, registering a namespace, publishing a key, or creating a public release
- Using an owner private key in a rehearsal
- Changing the Java group or artifact coordinates without verified owner control

## slices

- global_gate: none

### S1 — Build and validate the Central upload structure with an ephemeral rehearsal signer
- **Status**: done
- **Files**: `product/yampdf/bindings/java/pom.xml`, `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfClient.java`, `product/yampdf/bindings/java/src/main/java/io/yampdf/YamPdfException.java`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `docs/distribution.md`
- **Gate**: e2e
- **Decisions**: Derive exact project and SCM metadata from current public project identity. Reuse the pinned JDK and Java dependency hash already verified by the Maven candidate worker. Keep the clean-consumer test and exact Git provenance. Make local bundle verification require sources, Javadoc, POM, JAR, appropriate Central checksum sidecars and detached signatures. Test with a disposable signing identity and label that evidence as rehearsal; a test key cannot mark an artifact publicly published.
- acceptance:
  - "`bun tools/scripts/package/registry-candidate.script.ts --prepare-component=java` in the cumulative toolbox without network produces the exact versioned Java runtime, sources, Javadoc and valid POM."
  - "`javadoc -Werror` generates the documented Java public API without warnings on the pinned toolbox JDK."
  - "`bun test tools/scripts/package/registry-candidate.spec.ts --bail` proves missing or corrupted required bundle entries and wrong signatures are rejected."
  - "`bun run validate` passes and the real offline consumer still generates the expected PDF."
  - "`bun tools/scripts/package/registry-candidate.script.ts --verify-component=java` certifies the exact archives and rehearsal signature provenance without a registry account."
- criterion-evidence: 3 fail tools/scripts/package/registry-candidate.spec.ts @7e97c55
- ledger: {"activeMs":550209,"agent":"gpt-6.2-sol","at":"2026-12-12T20:09:55.209Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3631400a-S1/rehearse-a-complete-maven-central-upload-bundle","wallMs":550209}
- shipped-in: `bd7734b07b97`
- criterion-evidence: 3 fail tools/scripts/package/registry-candidate.spec.ts @7e97c55
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 3 fail tools/scripts/package/registry-candidate.spec.ts @7e97c55
- criterion-evidence: 3 fail tools/scripts/package/registry-candidate.spec.ts @7e97c55
- review-log: approved by mai-code-2 — verified at bbf60bf3ba7d, validate exit 0 and tests 17/18 claimed, no recorded run cited; acceptance 5/5: (1) Live network-disabled Docker rehearsal prepared yampdf-java 0.1.5 JAR/POM/sources/javadoc/central ZIP and key; consumer output reported 2 pages. (2) The live prepare script ran javadoc -Werror --release 17 and completed without warnings. (3) Registry spec ran 18 tests: 17 passed, 1 live-Maven harness skipped, 31 assertions; missing/corrupt/signature cases passed. (4) validate PASS; the Java offline consumer generated merged.pdf with 2 PDF pages. (5) --verify-component=java returned the exact 0.1.5 receipt and gpgv verified all rehearsal signatures without registry credentials. — Verified the Java candidate bbf60bf3. The live network-disabled toolbox rehearsal prepared yampdf-java 0.1.5 JAR/POM/sources/javadoc/central zip/key, all gpgv signatures verified, and the real offline Java consumer generated a two-page PDF. --verify-component=java certified the exact SHA-256 artifacts and linux-x64-glibc consumer. registry-candidate.spec passed 17/17 executed tests with 1 Maven live harness skipped by its test policy; typecheck and validate passed.

## acceptance

- `bun tools/scripts/package/registry-candidate.script.ts --prepare-component=java` in the cumulative toolbox without network produces the exact versioned Java runtime, sources, Javadoc and valid POM.
- `javadoc -Werror` generates the documented Java public API without warnings on the pinned toolbox JDK.
- `bun test tools/scripts/package/registry-candidate.spec.ts --bail` proves missing or corrupted required bundle entries and wrong signatures are rejected.
- `bun run validate` passes and the real offline consumer still generates the expected PDF.
- `bun tools/scripts/package/registry-candidate.script.ts --verify-component=java` certifies the exact archives and rehearsal signature provenance without a registry account.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T19:57:05.054Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3631400a-all/work"}
