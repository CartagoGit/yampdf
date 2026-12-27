---
id: f-e8e1615f
title: "Distribute the slim C and C++ SDK through certified GitHub Release assets"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:41:10.103Z
---

# f-e8e1615f — Distribute the slim C and C++ SDK through certified GitHub Release assets

## goal

Publish a single minimal, verifiable Linux x64 glibc SDK for the C and C++ bindings in this repository's GitHub Releases and certify its normal public CMake consumption.

## why

The shared C ABI, CMake files and disconnected C99/C++11 consumers already passed against a private aggregate archive. The owner authorized distributing the SDK in this repository on the condition that it does not grow the Git history or ship unrelated bulk.

## non-goals

- No binary committed to Git or Git LFS, browser archive, duplicate C and C++ artifact, extra repository or separate package registry.
- No claims about Windows, macOS or other Linux platforms before exact qualification.
- No edits to existing immutable public assets and no writes to another registry.

## slices

- global_gate: none

### S1 — Create and qualify the native-only SDK archive
- **Status**: review
- **Files**: `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/native-sdk-consumer.script.ts`, `docs/packaging.md`
- **Gate**: none
- **Decisions**: Reuse the existing Rust build and CMake staging. Package one native-only archive per qualified core version and platform using an explicit inventory of library, headers, CMake config, engine helper, compatibility metadata and exact notices, checksums and SBOM. Leave browser, Sass and unrelated language bindings to their existing managed delivery paths. Keep the existing aggregate archive for its existing consumers.
- acceptance:
  - "Run `bun run package -- --native-sdk` and inspect the archive allowlist, measured bytes and component/source digest. Run `bun tools/scripts/package/native-sdk-consumer.script.ts --package=DIR --engine=FILE --output=JSON` for the C99 and C++11 render/inspection from the extracted archive."
- shipped-in: `970e75fe2d90`
- ledger: {"activeMs":277673,"agent":"gpt-6.2-sol","at":"2026-12-27T19:50:20.673Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e8e1615f-S1/native-sdk-archive","wallMs":277673}
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Attach only the exact certified archive and provenance
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `docs/delendai/PROJECT-POLICY.md`, `releases/distribution.json`, `new:.github/workflows/publish-native-sdk.yml`, `new:tools/scripts/package/native-sdk-release.script.ts`, `new:tools/scripts/package/native-sdk-release.spec.ts`
- **Gate**: none
- **Decisions**: Record the owner's limited same-repository GitHub Release permission. Require canonical main, exact annotated project and core tags and the validated promotion before any attachment. Use GitHub artifact attestation and bind the archive, its checksum and inventory. Keep repository contents write access separate from build provenance permissions. Reuse an existing identical asset and reject a conflict. Link the core asset from the project release without uploading a second binary.
- acceptance:
  - "Run `bun test tools/scripts/package/native-sdk-release.spec.ts` with invalid tag, digest, candidate, unqualified platform, retry and conflicting existing asset cases. Run `bun run validate` and verify no registry or Git binary writes are possible through the workflow."
- shipped-in: `43a1eaa9132c`
- ledger: {"activeMs":93377,"agent":"gpt-6.2-sol","at":"2026-12-27T20:18:18.377Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e8e1615f-S2/publish-native-sdk","wallMs":93377}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/native-sdk-release.spec.ts @b4aff7f

### S3 — Qualify anonymous C and C++ installs and project their evidence
- **Status**: review
- **DependsOn**: [S2]
- **Files**: `libs/package-downloads/native-distribution.service.ts`, `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `docs/delendai/evidence/public-distribution-matrix.md`, `tools/scripts/package/native-sdk-release.script.ts`, `tools/scripts/package/native-sdk-release.spec.ts`
- **Gate**: none
- **Decisions**: Resolve one canonical GitHub core release and verify provenance, checksums and the complete archive inventory. Reuse shared native archive validation and bound the manifest, entry count and total unpacked size ahead of extraction. Require both signed C99 and C++11 proofs before admitting the shared archive. Download anonymously and exercise separate isolated C99 and C++11 consumers with existing engine verification and disconnected warm checks. Project the same exact asset and distinct consumer outcomes to both lanes. Keep pending status when proof is absent.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/package/native-sdk-release.spec.ts` for exact and missing native evidence, unpack limits and incomplete shared C/C++ proofs. Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=TAG --live --output=JSON` after the public archive is available."
- shipped-in: `54bde6e00ede`
- ledger: {"activeMs":1151469,"agent":"gpt-6.2-sol","at":"2026-12-27T21:33:26.469Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e8e1615f-S3/public-native-sdk-proof","wallMs":3475469}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/public-distribution-matrix.spec.ts,tools/scripts/package/native-sdk-release.spec.ts @54bde6e

## acceptance

- Run `bun run package -- --native-sdk` and inspect the archive allowlist, measured bytes and component/source digest. Run `bun tools/scripts/package/native-sdk-consumer.script.ts --package=DIR --engine=FILE --output=JSON` for the C99 and C++11 render/inspection from the extracted archive.
- Run `bun test tools/scripts/package/native-sdk-release.spec.ts` with invalid tag, digest, candidate, unqualified platform, retry and conflicting existing asset cases. Run `bun run validate` and verify no registry or Git binary writes are possible through the workflow.
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/package/native-sdk-release.spec.ts` for exact and missing native evidence, unpack limits and incomplete shared C/C++ proofs. Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=TAG --live --output=JSON` after the public archive is available.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:41:16.524Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-e8e1615f-all/work"}
