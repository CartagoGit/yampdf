---
id: d-bed5e219
title: "Align the first-production version guide with the release policy"
kind: docs
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T22:10:11.382Z
shipped-in:
  - "f87875f7a380"
---

# d-bed5e219 — Align the first-production version guide with the release policy

## goal

Describe when the first 1.0.0 milestone aligns the project and its Git-released components, and what remains independently authorized for registries.

## why

The latest audit confirmed that docs/versioning.md says every component reaches 1.0.0 independently. The release planner aligns the project and each Git-released component when moving from beta to the first production milestone. The current policy comment also uses publishable without distinguishing a Git release from registry publication. This contradicts the shared first-major milestone requested by the owner and obscures how experimental status or registry enablement is represented.

## non-goals

- Changing lifecycle stages, registry permissions, supported surfaces, or the release engine.
- Creating tags, publishing to a registry, or deploying any app.

## slices

- global_gate: none

### S1 — Document the shared first-major milestone and registry boundary
- **Status**: done
- **Files**: `docs/versioning.md`, `releases/policy.json`
- **Gate**: type
- **Decisions**: Link the version guide to the existing release policy and planner. Explain the shared first production baseline for components with Git releases, the independent component version calculations outside that transition, and why a tag is separate from authorization and evidence for a public registry.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` and `bun run validate`. The current release, pre-alpha minor behavior, and shared first production plan still pass. Verify the guide references the same lifecycle rule and explicitly preserves the existing per-registry publication gate."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @c8ed109
- ledger: {"activeMs":298416,"agent":"gpt-6.2-sol","at":"2026-12-15T22:19:17.416Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/d-bed5e219-S1/align-the-first-production-version-guide-with","wallMs":298416}
- shipped-in: `f87875f7a380`
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @c8ed109
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @c8ed109
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @c8ed109
- review-log: approved by gpt-5.6-luna — verified at f87875f7a380, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 1/1: (1) Exact baseline suite passed 27/27 with 219 expectations; validate passed. The guide and policy comment state the shared first-production 1.0.0/tag-prefix rule,… — Independent Luna review of exact proposal merge 44699ee049b52b4164eade258df3c474afb9a8e4. Confirmed docs-only scope, planner/policy linkage, and explicit separation of registry publication authorization from Git tags.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` and `bun run validate`. The current release, pre-alpha minor behavior, and shared first production plan still pass. Verify the guide references the same lifecycle rule and explicitly preserves the existing per-registry publication gate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T22:10:22.416Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/d-bed5e219-all/work"}
