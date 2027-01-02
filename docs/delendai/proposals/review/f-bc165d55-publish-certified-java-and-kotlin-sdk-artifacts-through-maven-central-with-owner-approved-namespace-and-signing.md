---
id: f-bc165d55
title: "Publish certified Java and Kotlin SDK artifacts through Maven Central with owner-approved namespace and signing"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:38:31.216Z
---

# f-bc165d55 — Publish certified Java and Kotlin SDK artifacts through Maven Central with owner-approved namespace and signing

## goal

Automate immutable Maven Central publication of the exact independently versioned Java component, and record proof of an ordinary real public Maven consumer from the guarded release workflow.

## why

The catalog currently identifies the io.yampdf:yampdf-java coordinate, with the most recent released Java component at 0.3.1, unpublished. The tracked source POM uses a development snapshot; the release candidate generator replaces it with the certified Java component version. The owner has configured Maven Portal username/password tokens. The owner confirmed the verified io.yampdf namespace. The owner-approved GPG signing key/passphrase and fingerprint remain unconfirmed. The existing publish-maven.yml is rehearsal-only, and the managed-worker private proof is a prerequisite.

## non-goals

- No Maven registry write until namespace entitlement, signing identity, release certification and specific publication authorization are confirmed.
- No coordinate rename, extra repository or separate engine unless the owner confirms the namespace requires a coordinate change.
- No additional Docker toolbox, credentials in command output, source files, fixtures or public logs.

## slices

- global_gate: none

### S1 — Admit exact certified candidate, create owner-signed immutable bundle and guard publication
- **Status**: review
- **Files**: `releases/distribution.json`, `releases/components.json`, `releases/compatibility.json`, `.github/workflows/publish-maven.yml`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/package/maven-publication.service.ts`, `new:tools/scripts/package/maven-publication.spec.ts`, `new:tools/scripts/package/maven-publication.script.ts`, `docs/distribution.md`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: Reuse planRegistryPublication and verifyRegistryReceipt to bind exact historical Java source/component tag, project promotion/certification, artifact inventory, managed-worker proof and current certified main publisher workflow separately. Maven Portal namespace must match io.yampdf (or owner-approved replacement, with coordinated package metadata policy). Authorize only the canonical catalog and guarded publish-maven environment once owner confirms prerequisites. Use MAVEN_CENTRAL_USERNAME and MAVEN_CENTRAL_PASSWORD and derive Bearer credentials in memory, no duplicated Base64 secret; use owner-approved MAVEN_GPG_PRIVATE_KEY and MAVEN_GPG_PASSPHRASE in isolated GNUPGHOME, validate fingerprint, generate detached .asc for the candidate JAR/POM/sources/Javadoc and required checksum sidecars; fixtures are rehearsal-only. Pack Maven repository layout deterministically, upload using Portal API publishingType=AUTOMATIC when explicitly authorized, poll deployment ID to bounded state, recover by exact public archive digests and durable deployment receipt after interruption. Never repeat uncertain uploads or overwrite an existing conflicting coordinate. Validate official documentation at https://central.sonatype.org/publish/publish-portal-api/ and https://central.sonatype.org/publish/requirements/; namespace guidance https://central.sonatype.org/register/namespace/.
- acceptance:
  - "Run `bun test tools/scripts/package/maven-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`; credential redaction, namespace/PGP mismatch, immutable public archive conflicts, terminal/retry status, and fail-closed workflow admission."
  - "Run `bun test tools/scripts/package/maven-publication.spec.ts`; disposable offline owner-signer fixture verifies coordinate, source artifact digests, POM metadata and each signature/checksum. Existing managed Java private default consumer proof and current JVM runtime/platform lanes are prerequisites for actual publication."
  - "Run `bun run typecheck` and `bun run validate`; no registry write while catalog authorization is false."
- shipped-in: `c9624606bda0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Verify real public Maven consumer and reconcile registry evidence
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/package/maven-public-consumer-proof.script.ts`, `new:tools/scripts/package/maven-public-consumer-proof.spec.ts`, `tools/scripts/package/public-consumer-receipt.service.ts`, `tools/scripts/package/java-default-proof.script.ts`, `new:tools/scripts/release/engine/record-maven.script.ts`, `new:tools/scripts/release/engine/tests/record-maven.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/release.script.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `package.json`
- **Gate**: type
- **Decisions**: Reuse shared Java managed default proof and public consumer receipt conventions. After authorized deployment reaches PUBLISHED, query real Maven Central exact group/artifact/version metadata, compare public byte identities to immutable candidate, and use an independently fresh toolbox container and standard Maven/Gradle dependency resolution without local artifact, custom repository or worker override. Cold online A5 render, inspect/merge/save, warm physically disconnected use, exact certified worker/browser identity, clean process/cache scratch, record actual registry availability and public proof in the canonical publication ledger, distribution status and public matrix. No public claim on uploader success alone.
- acceptance:
  - "Run `bun tools/scripts/package/maven-public-consumer-proof.script.ts` with an authorized published certified candidate; independent public Maven consumer resolves its exact version and real registry byte identity; same PDF/page size/text oracle, merge/inspect, worker and engine digests and no live runtime processes, disconnected warm success and owned scratch cleanup."
  - "Run `bun test tools/scripts/package/maven-public-consumer-proof.spec.ts`; reject false public source, wrong release metadata, wrong digest or runtime, failed oracle and absent cleanup."
  - "Run `bun run typecheck` and `bun run validate`; no production deployment or other registry write."
- shipped-in: `97b68f83568d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/maven-publication.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`; credential redaction, namespace/PGP mismatch, immutable public archive conflicts, terminal/retry status, and fail-closed workflow admission.
- Run `bun test tools/scripts/package/maven-publication.spec.ts`; disposable offline owner-signer fixture verifies coordinate, source artifact digests, POM metadata and each signature/checksum. Existing managed Java private default consumer proof and current JVM runtime/platform lanes are prerequisites for actual publication.
- Run `bun run typecheck` and `bun run validate`; no registry write while catalog authorization is false.
- Run `bun tools/scripts/package/maven-public-consumer-proof.script.ts` with an authorized published certified candidate; independent public Maven consumer resolves its exact version and real registry byte identity; same PDF/page size/text oracle, merge/inspect, worker and engine digests and no live runtime processes, disconnected warm success and owned scratch cleanup.
- Run `bun test tools/scripts/package/maven-public-consumer-proof.spec.ts`; reject false public source, wrong release metadata, wrong digest or runtime, failed oracle and absent cleanup.
- Run `bun run typecheck` and `bun run validate`; no production deployment or other registry write.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1755481,"agent":"gpt-6.2-sol","at":"2026-12-20T22:38:39.756Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-bc165d55-all/guarded-maven-publisher","wallMs":2485481}
