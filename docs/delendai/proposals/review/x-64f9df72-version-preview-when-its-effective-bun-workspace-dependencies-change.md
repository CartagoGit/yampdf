---
id: x-64f9df72
title: "Version Preview when its effective Bun workspace dependencies change"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T23:14:07.208Z
---

# x-64f9df72 — Version Preview when its effective Bun workspace dependencies change

## goal

Give Preview a new mechanical component version and changelog when a consumed root Bun catalog declaration or actual locked dependency changes.

## why

The audited regression was reproduced on the current checkout with the supplied isolated Git fixture. Changing only catalog.preact and its root lock resolution left all five Preview release fingerprints unchanged. Current fingerprinting considers only a component-local manifest and lock, and Preview has no versioned manifest registered.

## non-goals

- Publish packages or create tags
- Make every root manifest or unrelated lockfile modification bump Preview
- Change non-Bun component dependency fingerprints

## slices

- global_gate: none

### S1 — Account for the relevant Bun workspace graph in release fingerprints
- **Status**: review
- **Files**: `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `releases/components.json`
- **Gate**: type
- **Decisions**: Use existing source-at-revision readers. Register Preview's actual workspace manifest as a dependency input with no version field if needed. Project the consumed catalog values and canonical locked dependency records for the selected Bun workspace, respecting multiple consumers, nested/scoped resolution and relevant transitive packages. Preserve backwards compatibility for baselines predating the corresponding workspace or text lock, and avoid conflating the dependency change with a public contract break. Reuse the repository's Bun lock structure and derive consumer dependencies from the manifest, not a Preview-specific hardcoded package list. Verify mechanical bump and changelog and preserve fixed candidate idempotence.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/fingerprint.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves effective root catalog-only, lock-only and relevant transitive changes are detected, unrelated workspace changes do not bump Preview, and older baselines remain comparable."
  - "`bun test tools/scripts/release/engine/tests/ --bail` verifies planner bump, changelog, and repeat preparation without new versions on identical inputs."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/fingerprint.spec.ts @911b964
- ledger: {"activeMs":621430,"agent":"gpt-6.2-sol","at":"2026-12-13T07:16:59.430Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-64f9df72-S1/version-preview-when-its-effective-bun-workspace","wallMs":621430}
- shipped-in: `999b9984f8c5`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/fingerprint.spec.ts @911b964

## acceptance

- `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves effective root catalog-only, lock-only and relevant transitive changes are detected, unrelated workspace changes do not bump Preview, and older baselines remain comparable.
- `bun test tools/scripts/release/engine/tests/ --bail` verifies planner bump, changelog, and repeat preparation without new versions on identical inputs.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T23:14:21.173Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-64f9df72-all/work"}
