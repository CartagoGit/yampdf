---
id: x-53fc4f0a
title: "Require verified public SDK distribution and documentation before entering alpha"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:15:54.073Z
---

# x-53fc4f0a — Require verified public SDK distribution and documentation before entering alpha

## goal

Prevent a YamPdf alpha promotion until every supported ecosystem has a real package on its intended distributor, the required consumer checks and package documentation have passed, and the same release evidence drives the promotion and public dashboard.

## why

The owner requires public installation and current per-language documentation before alpha. The existing lifecycle check verifies the configured version channel, and the public distribution matrix records exact package behavior, but the live promotion path does not yet require the matrix outcome.

## non-goals

- No current lifecycle transition, registry write, package bootstrap or production deployment.
- Do not invent a second matrix, duplicate package inventory or treat private candidates as public packages.

## slices

- global_gate: none

### S1 — Bind the public distribution acceptance evidence to the candidate
- **Status**: review
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `new:tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `new:tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`, `releases/state.json`
- **Gate**: type
- **Decisions**: Extend the existing f-3201dc8b matrix evidence model only where a required check is missing. Derive required public lanes from the catalog, including separate C and C++ consumer evidence. Require Ruby once it is admitted as a supported ecosystem and explicitly block alpha while its first public distribution requirement remains unresolved. Preserve existing published receipts and use their exact version, tag, digest and source identities.
Require every admitted public lane to show a verified ordinary installation, real isolated PDF operation, required integrity/provenance, and the current package README plus correct docs and repository links. Generate and commit a small reviewed acceptance record that binds each lane and its evidence digest to the last complete pre-alpha release and the candidate's catalog and documentation input identities. Fail closed on absent, stale, unchecked, skip, mismatch or duplicate IDs.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts` with every required ecosystem, missing Java/Ruby, wrong package version/digest, skipped consumer, wrong documentation links and altered release or catalog identities."
  - "Run `bun run validate` and inspect the real pre-alpha baseline; it must report the actual missing lanes without changing lifecycle policy or publishing."
- shipped-in: `5c48cd2fa847`
- ledger: {"activeMs":1149471,"agent":"gpt-6.2-sol","at":"2026-12-27T22:39:08.471Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-53fc4f0a-S1/alpha-distribution-evidence","wallMs":1149471}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts,tools/scripts/package/public-distribution-matrix.spec.ts @46bbaf6

### S2 — Enforce the same evidence at promotion and tagging
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `new:tools/scripts/release/engine/alpha-distribution-check.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Use the same exact-revision alpha check from both promotion entry points. Run it before hosted promotion or tag mutation and keep the check available for read-only operator preflight.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` proving fail-before-mutation, exact admitted alpha input, pre-alpha behavior and existing idempotent recovery."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `1aed0a32c3f4`
- ledger: {"activeMs":242925,"agent":"gpt-6.2-sol","at":"2026-12-27T22:45:11.925Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-53fc4f0a-S2/wire-alpha-promotion-gate","wallMs":242925}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/release_gates.spec.ts,tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts @92b9a85

## acceptance

- Run `bun test tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts` with every required ecosystem, missing Java/Ruby, wrong package version/digest, skipped consumer, wrong documentation links and altered release or catalog identities.
- Run `bun run validate` and inspect the real pre-alpha baseline; it must report the actual missing lanes without changing lifecycle policy or publishing.
- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` proving fail-before-mutation, exact admitted alpha input, pre-alpha behavior and existing idempotent recovery.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:16:08.587Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-53fc4f0a-all/php-packagist-next"}
