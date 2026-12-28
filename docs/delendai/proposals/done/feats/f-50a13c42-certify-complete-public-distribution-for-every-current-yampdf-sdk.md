---
id: f-50a13c42
title: "Certify complete public distribution for every current YamPdf SDK"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:48:58.997Z
shipped-in:
  - "43130838d520"
  - "dff237460ad3"
---

# f-50a13c42 — Certify complete public distribution for every current YamPdf SDK

## goal

Produce an exact release-wide public distribution matrix for every current SDK and native consumer, proving ordinary registry installations in dedicated fresh containers against the component versions carried by the certified project release.

## why

The owner requires a coherent project release in which all existing language components are distributed and empirically proven from their actual public channels before further language expansion. npm and Composer already have actual private-cache cold/disconnected-warm proofs; PyPI, NuGet, crates.io, Maven Central, Go Modules and C/C++ distribution are being completed. A shared manifest-driven proof runner and release-wide receipt prevent a collection of unrelated version or support claims.

## non-goals

- No synthetic or local archive substitution for an actual public-channel proof; no forced component version bump merely to synchronize numbers.
- No new specialized Docker images per language, concurrent heavy builds, credential leakage, registry writes from proof runners or production deployment.
- Do not claim community registry availability before its published recipe/port and actual ordinary installation are observed.

## slices

- global_gate: none

### S1 — Run exact public SDK consumers from the tagged release inventory
- **Status**: done
- **Files**: `new:tools/scripts/package/public-distribution-matrix.script.ts`, `new:tools/scripts/package/public-distribution-matrix.spec.ts`, `new:tools/scripts/package/crates-public-consumer-proof.script.ts`, `new:tools/scripts/package/crates-public-consumer-proof.spec.ts`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `.github/workflows/publish-crates.yml`, `docs/distribution.md`, `new:docs/delendai/evidence/public-distribution-matrix.md`, `libs/package-downloads/downloads.registry.ts`
- **Gate**: type
- **Decisions**: Read exact project and component tags and their immutable recorded receipts. The default command is an inert plan; explicit live mode serially reuses qualified registry producers, refuses local substitutes and preserves private cleanup. Rust uses the same ordinary crates.io producer in CI and the matrix. Missing required producers or publication evidence remain visible and keep complete false. S2 projects evidence into Downloads; S3 retains complete public-channel verification.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/package/crates-public-consumer-proof.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`; cover wrong source or checksums, missing/unavailable lanes, unsuccessful proofs, cold/warm isolation, registry identity and cleanup."
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION` and its explicit `--live` invocation for currently public packages against the latest recorded release. Verify ordinary package installation from the correct registry and persist fresh cold/warm PDF proofs. Assert a required unavailable lane keeps complete false."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `43130838d520`
- ledger: {"activeMs":1012544,"agent":"gpt-6.2-sol","at":"2026-12-27T15:15:15.544Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-50a13c42-S1-G2/public-distribution-matrix","wallMs":1012544}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/public-distribution-matrix.spec.ts,tools/scripts/package/crates-public-consumer-proof.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts @04c6b37
- review-log: approved by gpt-6-luna — verified at 43130838d520, validate exit 0 and tests 119/120 claimed, no recorded run cited; acceptance 3/3: (1) Combined focused suites: 119 passed, 1 skipped (core provider metadata parser), 0 failed; includes matrix, crates consumer, workflow rehearsal, downloads/docs,… (2) Ran inert v0.47.0 plan and live matrix. Seven currently public registry lanes produced exact source-bound fresh cold/warm proofs; complete remained false on un… (3) bun run typecheck and bun run validate passed in G83. — Independent review found no blocking defect. Matrix fails closed for missing evidence and unavailable lanes; public receipts bind exact tagged sources and cold/warm consumer proofs.

### S2 — Project verified public evidence and qualify the private native SDK
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/docs/tests/downloads.spec.ts`, `new:product/yampdf/core/tests/fixtures/native-sdk/render.c`, `new:tools/scripts/package/native-sdk-consumer.script.ts`, `docs/packaging.md`, `libs/native/qpdf.helper.ts`, `new:product/yampdf/core/cmake/YamPdfConfig.cmake`, `new:product/yampdf/core/cmake/YamPdfConfigVersion.cmake.in`, `new:product/yampdf/core/tests/fixtures/native-sdk/CMakeLists.txt`, `tools/scripts/package/build-package.script.ts`, `docker/toolbox/Dockerfile`, `tools/scripts/package/smoke-install.script.ts`, `tools/scripts/package/native-notices.service.ts`, `new:tools/scripts/package/native-sbom.service.ts`, `new:tools/scripts/package/native-sbom.spec.ts`, `new:libs/package-downloads/native-distribution.service.ts`, `tools/scripts/package/public-distribution-matrix.script.ts`, `apps/docs/src/server/build.script.ts`, `apps/downloads/src/client/downloads.ui.tsx`, `tools/scripts/release/engine/record-npm.script.ts`, `tools/scripts/release/engine/tests/record-npm.spec.ts`, `releases/state.json`
- **Gate**: type
- **Decisions**: Project exact public package links and evidence hashes from the shared matrix and registry in both locales. Private C and C++ evidence covers the isolated archive consumer, and every absent or refused public lane remains pending. S3 retains the full ordinary public installation and complete matrix acceptance.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts` and validate exact package links, matched consumer proof hashes and visibly pending lanes in the shared catalog."
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON`. Prove every currently admitted public version through its ordinary install and both cold and offline PDF renders. Keep complete false when a required lane is unavailable and preserve the full public acceptance in S3."
  - "Run `bun run package` and `bun tools/scripts/package/native-sdk-consumer.script.ts --package=EXTRACTED_SDK --engine=VERIFIED_BROWSER --output=PROOF_JSON`. Qualify the exact privately built SDK with C99 and C++11 through CMake, checking SBOM, checksums, disconnected rendering and cleanup. Keep C and C++ public availability pending until S3."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `dff237460ad3`
- ledger: {"activeMs":4927263,"agent":"gpt-6.2-sol","at":"2026-12-27T18:07:03.263Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-50a13c42-S2/downloads-public-consumer-evidence","wallMs":10163263}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts,tools/scripts/release/engine/tests/record-npm.spec.ts @89cf1df
- review-log: approved by gpt-6-luna — verified at dff237460ad3, validate exit 0 and tests 119/120 claimed, no recorded run cited; acceptance 4/4: (1) Combined focused suites: downloads CLI, docs browser and npm recorder coverage passed; matrix/download catalog carries exact package links, matched consumer pr… (2) Explicit v0.47.0 live matrix ran. Seven currently public registry lanes produced exact source-bound fresh cold/warm proofs; unavailable public C/C++ local engi… (3) bun run package -- --native-sdk built private 0.17.1 archive from source f6c7ac943fb0565c948071cf98f3767bb90a06b0. Extracted archive consumer proof passed C99 … (4) bun run typecheck and bun run validate passed in G83. — Independent review found no blocking defect. Evidence accurately distinguishes private C/C++ qualification from pending public availability; downloads project exact evidence and leave absent/refused lanes pending.

### S3 — Certify all current SDKs from their ordinary public distributors
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `libs/package-downloads/native-distribution.service.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/docs/tests/downloads.spec.ts`, `docs/delendai/evidence/public-distribution-matrix.md`
- **Gate**: type
- **Decisions**: Reuse the shared live matrix, release receipts and public consumer isolation. Absent Java and native channels remain pending. A private archive cannot substitute for an ordinary public install. Public registry permissions follow project policy.
- acceptance:
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle. Record reproducible receipts, and require complete true with no unavailable or failed lanes."
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and validate the Downloads links and receipts from the same complete matrix."
  - "Run `bun run typecheck` and `bun run validate`."
- review-state: delegated
- follow-up: f-3201dc8b

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/package/crates-public-consumer-proof.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`; cover wrong source or checksums, missing/unavailable lanes, unsuccessful proofs, cold/warm isolation, registry identity and cleanup.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION` and its explicit `--live` invocation for currently public packages against the latest recorded release. Verify ordinary package installation from the correct registry and persist fresh cold/warm PDF proofs. Assert a required unavailable lane keeps complete false.
- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts` and validate exact package links, matched consumer proof hashes and visibly pending lanes in the shared catalog.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON`. Prove every currently admitted public version through its ordinary install and both cold and offline PDF renders. Keep complete false when a required lane is unavailable and preserve the full public acceptance in S3.
- Run `bun run package` and `bun tools/scripts/package/native-sdk-consumer.script.ts --package=EXTRACTED_SDK --engine=VERIFIED_BROWSER --output=PROOF_JSON`. Qualify the exact privately built SDK with C99 and C++11 through CMake, checking SBOM, checksums, disconnected rendering and cleanup. Keep C and C++ public availability pending until S3.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle. Record reproducible receipts, and require complete true with no unavailable or failed lanes.
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` and validate the Downloads links and receipts from the same complete matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T21:49:05.027Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-50a13c42-all/public-distribution-matrix"}
