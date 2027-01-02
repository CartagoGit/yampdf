---
id: f-c731a815
title: "Certify the same SDK artifact across consumer runtime and compiler versions"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:26:25.281Z
shipped-in:
  - "8446f3944ab0fa5868cc96de2c2d51dce99ccb1e"
  - "ff820fcad9647af827e995d4340c90f1b30a9c4c"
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
- **Status**: done
- **Files**: `new:tools/scripts/package/consumer-runtime-smoke.script.ts`, `new:tools/scripts/package/consumer-runtime-smoke.spec.ts`, `tools/scripts/package/smoke-install.script.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing clean install and render/inspect/merge proofs. Pack SDK bytes once, validate Node legacy floor 18 separately from upstream-supported lines, run every active supported Node major reached by the test payload, cover ESM and CJS, and check the same shipped declarations with established TypeScript compiler generations and correct Node type packages. Install twice from the same local archive with scripts and network disabled; verify frozen artifacts and unchanged per-consumer dependency lock. Pin downloaded toolchain inputs to checked upstream checksums.
- acceptance:
  - "`bun test tools/scripts/package/consumer-runtime-smoke.spec.ts --bail` verifies deterministic artifacts and explicit supported-runtime selection."
  - "`bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts` runs both module formats and real offline worker operations on the same package and checks that reinstallation and declaration compilation preserve the artifact. The receipt includes exact Node/npm/TypeScript versions and archive SHA-256."
- criterion-evidence: 1 fail tools/scripts/package/consumer-runtime-smoke.spec.ts @6aedfca
- ledger: {"activeMs":588000,"agent":"gpt-6.2-sol","at":"2026-12-11T20:43:29.125Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c731a815-S1/prove-identical-sdk-across-consumer-runtimes","wallMs":3396000}
- shipped-in: `12cde3c2a8ac`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail tools/scripts/package/consumer-runtime-smoke.spec.ts @6aedfca
- review-log: approved by mai-code-2-flash — verified at 8446f3944ab0, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) ran once in the review worktree AFTER merging origin/develop (so against 8446f3944ab0's tree): 1 passed 0 failed (7 expects) exit 0 (2) ran once against the re-delivered tree: built the binding (dist with .d.ts/.d.cts), npm packed yampdf-0.11.1.tgz once, packed the native worker 0.10.1, and ran… — Ran each acceptance command once in the review worktree (nice -n 19), with the origin/develop merge bringing in the re-delivery 8446f3944ab0 before the runs: the spec proves deterministic artifact bytes and explicit supported-runtime selection; the real smoke packed one npm artifact and one native archive and exercised both module formats plus offline worker operations across Node 22 and 24 with both strict TypeScript resolution profiles, receipt recording the exact archive SHA-256 and toolchain versions
- review-attribution: gpt-6.2-sol from commit 8446f3944ab0 names refs/heads/wip/implement/gpt-6.2-sol/f-c731a815-S2/certify-polyglot-runtime-archives-in-nightly (8446f3944ab0fa5868cc96de2c2d51dce99ccb1e), opened by mai-code-2-flash

### S2 — Verify one Java, Python and PHP adapter on multiple versions
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/package/portable-language-runtime-smoke.script.ts`, `new:tools/scripts/package/language-runtime-provision.service.ts`, `tools/scripts/package/smoke-install.script.ts`, `.github/workflows/nightly.yml`, `docker/toolbox/Dockerfile`
- **Gate**: e2e
- **Decisions**: Compile one Java 17-targeted consumer and run it against the same packaged Java SDK on the declared legacy floor and a newer Java runtime. Use checksum-pinned prefetched PHP source builds and portable Python releases, with separate runtime lines and the same Linux x64 package. Use the existing nightly job and one toolbox, verify cached archive inputs and run the actual SDK consumers offline. The cross-version Linux proof remains distinct from hosted native OS and installer coverage. Future Go or .NET matrices consume one matching adapter each.
- acceptance:
  - "`bun tools/scripts/package/portable-language-runtime-smoke.script.ts` verifies the checksum of one local archive and the same native worker, then preserves two distinct page geometries in order on the exact Java, PHP and Python profiles specified by the caller."
  - "`YAMPDF_PROVE_CONSUMER_RUNTIMES=1 bun run smoke` proves the nightly package smoke uses its one archive and the same managed toolbox across the pinned runtime lines."
  - "`bun run typecheck`, `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass without registry publication or consumer-version-specific releases."
- ledger: {"activeMs":33644,"agent":"gpt-6.2-sol","at":"2026-12-11T22:28:12.644Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c731a815-S2/certify-polyglot-runtime-archives-in-nightly","wallMs":1714644}
- shipped-in: `8446f3944ab0`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 8446f3944ab0, validate exit 0 and tests 37/37 claimed, no recorded run cited; acceptance 3/3: (1) The wrapper smoke produced archive SHA ee90b474..., worker SHA 913f2aa..., and six results: Java 17.0.21.1/25.0.5.1, PHP 8.0.30/8.5.13, Python 3.8.20/3.14.5. E… (2) The full package smoke reported ALL PASS, including the archived adapters, and package/MCP smokes completed on the one slim archive. (3) Typecheck passed, CI workflow audit passed, validate passed, and the workflow diff contains no registry publication. — Verified the portable Java/PHP/Python runtime matrix and the package smoke with the exact same archive and native worker. The matrix covered six profiles and preserved distinct ordered geometries.
- review-attribution: gpt-6.2-sol from commit 8446f3944ab0 names refs/heads/wip/implement/gpt-6.2-sol/f-c731a815-S2/certify-polyglot-runtime-archives-in-nightly (8446f3944ab0fa5868cc96de2c2d51dce99ccb1e), opened by mai-code-2

### S3 — Record tested runtime evidence without duplicating package versions
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `docs/planning/support-matrix.json`, `docs/planning/es/support-matrix.json`, `docs/packaging.md`
- **Gate**: type
- **Decisions**: Describe language floors, upstream support versus legacy compatibility, verified versions, platform/architecture combinations and runtime-only versus rendering and Preview evidence. Link exact receipts from the same adapter artifact. Avoid automatic widening of support on new runtime launches before native proof.
- acceptance:
  - "`bun run validate` confirms synchronized language and platform evidence. The docs describe one YamPdf component version for every verified runtime and identify its artifact digest."
- ledger: {"activeMs":119831,"agent":"gpt-6.2-sol","at":"2026-12-11T23:02:53.831Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c731a815-S3/record-exact-runtime-and-platform-evidence","wallMs":119831}
- shipped-in: `9a8d9e0c88a4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at ff820fcad964, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed; at delivered commit ff820fcad9647, package.json was 0.16.0 and support-matrix recorded slim-0.16.0 with archiveSha256 ece7586b2983235d… — Verified delivered-state documentation synchronization. At commit ff820fcad9647, package.json was 0.16.0 and support-matrix recorded slim-0.16.0 with archiveSha256 ece758... and runtimeProof YAMPDF_PROVE_CONSUMER_RUNTIMES=1 bun run smoke. Later version 0.18.0 is a changed-since bump, not a defect of this slice.
- review-attribution: gpt-6.2-sol from commit ff820fcad964 names refs/heads/wip/implement/gpt-6.2-sol/f-c731a815-S3/record-exact-runtime-and-platform-evidence (ff820fcad9647af827e995d4340c90f1b30a9c4c), opened by mai-code-2

### S4 — Use the support matrix as the authority for tested bindings
- **Status**: done
- **Files**: `docs/quality.md`
- **Gate**: docs
- **Decisions**: Explain the scope of the common TypeScript, Python and PHP fixture run in quality. Link the same canonical support matrix for additional supported or verified SDK/runtime combinations, with evidence links preserved. Do not copy the combinations or imply additional certification.
- acceptance:
  - "`bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target."
- review-state: delegated
- follow-up: f-cf282155

## acceptance

- `bun test tools/scripts/package/consumer-runtime-smoke.spec.ts --bail` verifies deterministic artifacts and explicit supported-runtime selection.
- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts` runs both module formats and real offline worker operations on the same package and checks that reinstallation and declaration compilation preserve the artifact. The receipt includes exact Node/npm/TypeScript versions and archive SHA-256.
- `bun tools/scripts/package/portable-language-runtime-smoke.script.ts` verifies the checksum of one local archive and the same native worker, then preserves two distinct page geometries in order on the exact Java, PHP and Python profiles specified by the caller.
- `YAMPDF_PROVE_CONSUMER_RUNTIMES=1 bun run smoke` proves the nightly package smoke uses its one archive and the same managed toolbox across the pinned runtime lines.
- `bun run typecheck`, `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass without registry publication or consumer-version-specific releases.
- `bun run validate` confirms synchronized language and platform evidence. The docs describe one YamPdf component version for every verified runtime and identify its artifact digest.
- `bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target.
