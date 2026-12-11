---
id: f-c731a815
title: "Certify the same SDK artifact across consumer runtime and compiler versions"
kind: feat
status: in-progress
type: proposal
track: distribution
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:26:25.281Z
---

# f-c731a815 — Certify the same SDK artifact across consumer runtime and compiler versions

## goal

Build each YamPdf adapter once per adapter version, then test those identical bytes under a realistic compatibility range of consumer compilers and runtimes. Reinstalling the same artifact is repeatable.

## why

The published compatibility manifests identify one version per adapter. Current tests favor one toolbox Java runtime, one Python/PHP runtime, and Node minimum/LTS samples. Bytecode targets, package metadata and syntax floors alone do not prove that the released package works under supported runtimes or compiler versions. Platform-specific native workers are independent from consumer runtime versions. See https://nodejs.org/en/about/previous-releases, https://devguide.python.org/versions/, https://www.php.net/supported-versions.php and https://docs.oracle.com/en/java/javase/17/migrate/jdk-migration-guide.pdf.

## non-goals

- Create a YamPdf version or a separate package for each consumer runtime. Publish nothing to registries or upload release binaries.
- Claim compatibility with untested future versions, arbitrary historical language versions or unsupported toolchains.
- Replace the native platform certification and archive installation evidence in f-bd2cd0e5 and f-e70bcb91. Keep generic adapters thin over the neutral worker contract.

## slices

- global_gate: none

### S1 — Certify one Node package and declarations across consumer versions
- **Status**: pending
- **Files**: `new:tools/scripts/package/consumer-runtime-smoke.script.ts`, `new:tools/scripts/package/consumer-runtime-smoke.spec.ts`, `tools/scripts/package/smoke-install.script.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing clean install and render/inspect/merge proofs. Pack SDK bytes once, validate Node legacy floor 18 separately from upstream-supported lines, run every active supported Node major reached by the test payload, cover ESM and CJS, and check the same shipped declarations with established TypeScript compiler generations and correct Node type packages. Install twice from the same local archive with scripts and network disabled; verify frozen artifacts and unchanged per-consumer dependency lock. Pin downloaded toolchain inputs to checked upstream checksums.
- acceptance:
  - "`bun test tools/scripts/package/consumer-runtime-smoke.spec.ts --bail` verifies deterministic artifacts and explicit supported-runtime selection."
  - "`bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts` runs both module formats and real offline worker operations on the same package and checks that reinstallation and declaration compilation preserve the artifact. The receipt includes exact Node/npm/TypeScript versions and archive SHA-256."
- criterion-evidence: 1 fail tools/scripts/package/consumer-runtime-smoke.spec.ts @6aedfca
- ledger: {"activeMs":588000,"agent":"gpt-6.2-sol","at":"2026-12-11T20:43:29.125Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c731a815-S1/prove-identical-sdk-across-consumer-runtimes","wallMs":3396000}

### S2 — Verify one Java, Python and PHP adapter on multiple versions
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/java-sdk-smoke.script.ts`, `new:tools/scripts/package/portable-language-runtime-smoke.script.ts`, `new:.github/workflows/sdk-runtime-compatibility.yml`
- **Gate**: e2e
- **Decisions**: Compile one Java 17-target JAR and run the same bytes on the declared runtime floor and newer supported Java versions; a JDK used to build the consumer does not determine the YamPdf version. Exercise the same source/wheel/package candidates on the declared Python/PHP floors and current supported versions where available, keeping EOL compatibility proof distinct from security maintenance and documenting the tested runtime floor if different. Extend the same design to the existing Go/.NET SDKs as their target versions are independently proven. Use one toolbox definition and existing native worker artifacts with no registry publication.
- acceptance:
  - "`bun tools/scripts/package/portable-language-runtime-smoke.script.ts` verifies shared archive and native worker digests plus real PDF behavior on the declared Java, PHP and Python matrix."
  - "`bun run validate` verifies workflow and package rules without outputting or publishing new consumer-version-specific releases."

### S3 — Record tested runtime evidence without duplicating package versions
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `docs/planning/support-matrix.json`, `docs/planning/es/support-matrix.json`, `docs/packaging.md`
- **Gate**: type
- **Decisions**: Describe language floors, upstream support versus legacy compatibility, verified versions, platform/architecture combinations and runtime-only versus rendering and Preview evidence. Link exact receipts from the same adapter artifact. Avoid automatic widening of support on new runtime launches before native proof.
- acceptance:
  - "`bun run validate` confirms synchronized language and platform evidence. The docs describe one YamPdf component version for every verified runtime and identify its artifact digest."

## acceptance

- `bun test tools/scripts/package/consumer-runtime-smoke.spec.ts --bail` verifies deterministic artifacts and explicit supported-runtime selection.
- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts` runs both module formats and real offline worker operations on the same package and checks that reinstallation and declaration compilation preserve the artifact. The receipt includes exact Node/npm/TypeScript versions and archive SHA-256.
- `bun tools/scripts/package/portable-language-runtime-smoke.script.ts` verifies shared archive and native worker digests plus real PDF behavior on the declared Java, PHP and Python matrix.
- `bun run validate` verifies workflow and package rules without outputting or publishing new consumer-version-specific releases.
- `bun run validate` confirms synchronized language and platform evidence. The docs describe one YamPdf component version for every verified runtime and identify its artifact digest.
