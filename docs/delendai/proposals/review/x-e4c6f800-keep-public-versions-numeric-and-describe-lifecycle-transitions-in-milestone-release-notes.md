---
id: x-e4c6f800
title: "Keep public versions numeric and describe lifecycle transitions in milestone release notes"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T19:53:12.295Z
---

# x-e4c6f800 — Keep public versions numeric and describe lifecycle transitions in milestone release notes

## goal

Publish numeric versions for the project and components and record the lifecycle explicitly from release policy.

## why

The first untagged alpha preparation included a suffix despite a numeric version requirement. Preserve historical releases and regenerate from the certified baseline.

## non-goals

- Do not move historical tags, duplicate a lifecycle alias or publish a suffixed candidate.

## slices

- global_gate: none

### S1 — Separate lifecycle milestones from SemVer suffixes
- **Status**: review
- **Files**: `tools/scripts/release/engine/lifecycle.helper.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Use policy at the tagged revisions for milestone discovery, retain historical suffixed note reconstruction, and enforce numeric 0.x releases before production.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests` for numeric and historical milestones and live gates."
- shipped-in: `4eb43182adfa`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S2 — Regenerate the untagged alpha preparation using ordinary numeric planning
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Remove only the previous unpublished mechanical preparation and regenerate with the Release Engine using the existing lifecycle policy.
- acceptance:
  - "Run `bun run validate` and verify the numeric project and component plan against the last released tag."
- shipped-in: `f8a1157e567f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/release/engine/tests` for numeric and historical milestones and live gates.
- Run `bun run validate` and verify the numeric project and component plan against the last released tag.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":623137,"agent":"gpt-6.3-astra","at":"2026-12-29T19:53:27.863Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-e4c6f800-all/numeric-lifecycle","wallMs":623137}
