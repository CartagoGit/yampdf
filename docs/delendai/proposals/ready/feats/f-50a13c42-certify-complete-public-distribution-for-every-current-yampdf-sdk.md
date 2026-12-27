---
id: f-50a13c42
title: "Certify complete public distribution for every current YamPdf SDK"
kind: feat
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T21:48:58.997Z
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

### S1 — Unify exact release-wide public consumer certification and evidence projection
- **Status**: pending
- **Files**: `new:tools/scripts/package/public-distribution-matrix.script.ts`, `new:tools/scripts/package/public-distribution-matrix.spec.ts`, `new:tools/scripts/package/crates-public-consumer-proof.script.ts`, `new:tools/scripts/package/crates-public-consumer-proof.spec.ts`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `.github/workflows/publish-crates.yml`, `docs/distribution.md`, `new:docs/delendai/evidence/public-distribution-matrix.md`, `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`
- **Gate**: type
- **Decisions**: Read the exact certified project tag, component catalog, distribution catalog and immutable publication receipts. Derive required current language channels from the canonical catalog and existing C ABI distribution, including Conan Center and vcpkg once admitted. Reuse shared public consumer runners/receipts and provider-specific tests rather than implement a second installer or version source. Every required channel must present public version, exact source/tag, public archive integrity, a new provider-qualified disposable consumer container, no host caches or secrets, ordinary install/import, actual PDF generation and supported operation smoke, verified native worker or ABI and managed browser, disconnected warm path where applicable, and verified cleanup. Record and distinguish download, install, generation and warm timings; retain receipt hashes, toolchain/platform identities and failure reasons. Run heavyweight lanes sequentially with bounded memory, reuse the existing toolbox image, and clean scratch on completion or failure. Default command is inert plan; explicit --live executes only read-only public installations. Matrix completion fails when any required current channel is missing, unverified, incorrect or unavailable. Release-wide artifact links exact per-component versions and actual public receipt evidence; carried unchanged public versions remain valid when observed and exercised again. Publish the release-wide certification through the existing guarded release mechanism only after all required channels are certified; no new independent distribution truth. Extend scope with concrete provider adapters once their canonical implementations land. Project the exact public package page and release-wide proof artifact link through the existing Downloads registry/catalog and UI, preserving shared styles/locales. Each package link must resolve to its real versioned public listing (or exact public package page when versions use separate paths). Show verified availability and actual consumer proof state separately, and do not display inaccessible or unverified listings as passed.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with missing/incorrect receipts, wrong tag/version, local substitute, failed container, network isolation and cleanup, carried version, and complete matrix cases; require fail-closed behavior."
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle; record reproducible receipts, no unavailable lane may be marked passed."
  - "Run `bun run typecheck` and `bun run validate`; confirm generated release-wide proof references authoritative component versions, all channel URLs and exact receipts, and no credentials, temporary build/cache residue or manual version edits."
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts` and validate the Downloads view against the authoritative matrix, with working per-package hyperlinks and exact verification receipt references; missing/unverified channels remain visibly pending."

### S2 — Project full public consumer evidence into Downloads
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`
- **Gate**: type
- **Decisions**: Project exact public package links and release evidence hashes from the shared matrix and registry; show availability separately from a fresh actual public installation and PDF proof. Bind each exact provider archive and certified source, including the native C and C++ channels when admitted. Preserve responsive shared components and translation. Keep every absent, invalid or refused lane visible as pending. Certify the full public matrix only after every required producer and ordinary public install exists, including Maven and C/C++.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts` and validate the Downloads view against the authoritative matrix, with working per-package hyperlinks and exact verification receipt references; missing/unverified channels remain visibly pending."
  - "Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle; record reproducible receipts, no unavailable lane may be marked passed."
  - "Run `bun run typecheck` and `bun run validate`."

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with missing/incorrect receipts, wrong tag/version, local substitute, failed container, network isolation and cleanup, carried version, and complete matrix cases; require fail-closed behavior.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle; record reproducible receipts, no unavailable lane may be marked passed.
- Run `bun run typecheck` and `bun run validate`; confirm generated release-wide proof references authoritative component versions, all channel URLs and exact receipts, and no credentials, temporary build/cache residue or manual version edits.
- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts` and validate the Downloads view against the authoritative matrix, with working per-package hyperlinks and exact verification receipt references; missing/unverified channels remain visibly pending.
- Run `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION --live --output=ABSOLUTE_CHECKPOINT_JSON` on the next coherent release once all current SDK distributors are ready. Each required channel must install from its actual public registry in an independently isolated consumer and pass the real PDF oracle; record reproducible receipts, no unavailable lane may be marked passed.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T21:49:05.027Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-50a13c42-all/public-distribution-matrix"}
