---
id: x-c9a28286
title: "Record Packagist project tags alongside the certified PHP component version"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:09:15.146Z
---

# x-c9a28286 — Record Packagist project tags alongside the certified PHP component version

## goal

Make the release ledger, downloads tools and public documentation report the actual Composer version and the PHP component that it installs.

## why

Packagist indexes the monorepo's root manifest at ordinary project tags after f-dac3fb45. The nested manifest, component candidate and PHP changelog retain their component version. The current Downloads package identity has a single published version field and accepts a non-npm publication from a version string alone. An internal PHP candidate or a GitHub release must not appear as a Packagist publication.

## non-goals

- Register, update or publish a package on Packagist.
- Add a split PHP repository or require consumer Composer configuration.
- Change existing npm publication receipts or relabel historical PHP component tags.

## slices

- global_gate: none

### S1 — Verify and project Packagist publication evidence
- **Status**: pending
- **Files**: `new:tools/scripts/release/engine/record-packagist.script.ts`, `new:tools/scripts/release/engine/tests/record-packagist.spec.ts`, `libs/package-downloads/downloads.registry.ts`, `releases/state.json`, `releases/components.json`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Read anonymous official registry metadata and support read-only rehearsal before first publication. Bind the projected registry version and canonical package name to the exact annotated project tag and source/dist reference. Read the PHP component version and compatible core from the tree at that commit, and require the release engine to confirm the component provenance. Store the observed registry version separately from the independently tagged installed SDK version. Scope any ledger mutation to an explicit record operation that has verified metadata and the canonical release. Reuse existing validation, repository and release identity helpers. Update Downloads only from verified evidence and keep unpublished candidates separate. Use local fixtures for tag/reference mismatch, non-indexed registry, replay and digest handling; no registry write and no fake published ledger entry. Declare the root Composer adapter as an existing PHP productionInputs path so manifest-only distribution changes advance the correct release fingerprints.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/record-packagist.spec.ts` verifies exact public source reference matching, project and component version distinction, unpublished status, and idempotent recording in a synthetic ledger."
  - "`bun run validate` verifies the canonical ledger, compatibility projection and downloads identity remain coherent without marking Packagist published."
  - "`bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` verifies a root Composer manifest change affects the PHP production fingerprint while documentation and version-only fixture changes preserve the established behavior."

## acceptance

- `bun test tools/scripts/release/engine/tests/record-packagist.spec.ts` verifies exact public source reference matching, project and component version distinction, unpublished status, and idempotent recording in a synthetic ledger.
- `bun run validate` verifies the canonical ledger, compatibility projection and downloads identity remain coherent without marking Packagist published.
- `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` verifies a root Composer manifest change affects the PHP production fingerprint while documentation and version-only fixture changes preserve the established behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:09:19.748Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-c9a28286-all-G2/packagist-publication-evidence"}
