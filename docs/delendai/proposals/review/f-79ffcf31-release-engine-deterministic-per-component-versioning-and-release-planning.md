---
id: f-79ffcf31
title: "Release Engine — deterministic per-component versioning and release planning"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T01:05:05.096Z
last-transition-id: 9a6fd1c7-16aa-4f5c-bb53-86339ab963fd
last-correlation-id: 9a6fd1c7-16aa-4f5c-bb53-86339ab963fd
last-transition-from: in-progress
last-transition-at: 2026-12-04T01:33:07.151Z
shipped-in:
  - "43d8a334efda3d570cd2af96480e12c5de000377"
---

# f-79ffcf31 — Release Engine — deterministic per-component versioning and release planning

## goal

Give every YamPdf component (Rust core, TypeScript, Python, PHP) its own SemVer line, and decide every version MECHANICALLY: the Release Engine computes fingerprints (implementation, public API, contract, dependencies, package) against the last release, classifies the impact with ordered rules, propagates it through the dependency graph, and produces a reviewable release plan. The owner approves the plan; nobody — human or AI — types a version.

## why

The owner requires that publishing to each package manager is decided automatically and mechanically, never by AI interpretation: a change in the core must propagate to the bindings that adopt it, a change exclusive to one language must publish only that language, and each language must be able to reach its own release independently. Today the repository has one global version (package.json 0.6.0) while the actual distributable components carry unrelated versions (core crate 0.1.0, ts 0.2.0, python 0.2.0, php 0.1.0) with nothing connecting them.

## non-goals

- No registry publication (owner-gated, PROJECT-POLICY §2.6) — the engine prepares and dry-runs only
- No component is republished by this proposal; it only creates the machinery and aligns the ledger
- No macOS/Windows runners or platform claims
- No contract change (still v0)

## slices

- global_gate: lint

### S1 — Component registry, release policy and ledger
- **Status**: review
- **Files**: `new:releases/components.json`, `new:releases/policy.json`, `new:releases/state.json`, `new:docs/versioning.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "releases/components.json declares every component (core, ts, python, php, preview) with path, kind, registry, manifest, version field, tag prefix, dependencies and validations; releases/policy.json declares the ordered classification rules, the propagation rule and the validation rule; releases/state.json records the version every component carries, what was published to a registry and the last release"
  - "docs/versioning.md documents the model: independent SemVer lines per component, the fingerprints, the classification table, the propagation through the dependency graph, the commands and the owner's single approval step"
- shipped-in: `43d8a334efda`
- review-state: in_review
- review-implementer: claude-opus-4.8

### S2 — Release Engine implementation (analyzers, fingerprints, planner, commands)
- **Status**: review
- **Files**: `new:tools/scripts/release/engine/analyzer.model.ts`, `new:tools/scripts/release/engine/git.helper.ts`, `new:tools/scripts/release/engine/hash.helper.ts`, `new:tools/scripts/release/engine/registry.helper.ts`, `new:tools/scripts/release/engine/surface.analyzer.ts`, `new:tools/scripts/release/engine/fingerprint.service.ts`, `new:tools/scripts/release/engine/classify.service.ts`, `new:tools/scripts/release/engine/version.helper.ts`, `new:tools/scripts/release/engine/planner.service.ts`, `new:tools/scripts/release/engine/plan.script.ts`, `new:tools/scripts/release/engine/prepare.script.ts`, `new:tools/scripts/release/engine/changelog.script.ts`, `new:tools/scripts/release/engine/tests/engine.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/plan.script.ts` prints a deterministic plan per component: current version, computed next version, the rule that fired, the reason, the validations required and the publication order; the baseline is the LAST RELEASE (recorded revision or last git tag), never the parent of the target commit"
  - "`bun tools/scripts/release/engine/prepare.script.ts` writes the computed versions into the manifests and the ledger mechanically, is idempotent and refuses to run when the plan has blockers"
  - "`bun tools/scripts/release/engine/changelog.script.ts` renders the per-component changelog entries from the same plan (rule, reason, added/changed/removed symbols)"
  - "`bun test tools/scripts/release/engine/tests/` passes and proves: a pure reformat is never an API change, a removed symbol is breaking, a new symbol is minor, an implementation-only change is patch, accumulated bumps take the maximum and never the sum, a pre-1.0 breaking change is published as the next minor, and the same inputs always produce the same plan"
- shipped-in: `43d8a334efda`
- review-state: in_review
- review-implementer: claude-opus-4.8

### S3 — Gate, owner shortcut and CI for the Release Engine
- **Status**: done
- **Files**: `tools/scripts/validate/validate.script.ts`, `package.json`, `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun run validate` fails when a manifest version differs from the ledger, when a version is not plain semver, when a dependency is unknown or when a publishable component is missing from the ledger (negative proof: change a manifest version and the gate fails naming the component)"
  - "package.json exposes `bun run release:plan` pointing at the engine plan command, and the validate gate audits that shortcut"
  - "pr.yml gate job runs the Release Engine test suite and nightly.yml runs it in the Tier-1 matrix; all three workflows still parse and the CI workflow audit passes"
- shipped-in: `43d8a334efda`
- review-state: done
- review-implementer: claude-opus-4.8
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 43d8a334efda, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 3/3: (1) VERIFIED at 43d8a33: baseline validate exit 0; core 0.1.0->0.1.1 => exit 1 'releases: core: manifest version 0.1.1 differs from the ledger 0.1.0'; restored => … (2) VERIFIED: package.json release:plan -> tools/scripts/release/engine/plan.script.ts; bun run release:plan exit 0; validate prints ok 'owner shortcuts present (.… (3) VERIFIED: pr.yml gate step runs bun test tools/scripts/release/engine/tests/; nightly.yml Full parity battery (matrix.runtime==bun) runs it; yaml.safe_load par… [another instance]

## acceptance

- releases/components.json declares every component (core, ts, python, php, preview) with path, kind, registry, manifest, version field, tag prefix, dependencies and validations; releases/policy.json declares the ordered classification rules, the propagation rule and the validation rule; releases/state.json records the version every component carries, what was published to a registry and the last release
- docs/versioning.md documents the model: independent SemVer lines per component, the fingerprints, the classification table, the propagation through the dependency graph, the commands and the owner's single approval step
- `bun tools/scripts/release/engine/plan.script.ts` prints a deterministic plan per component: current version, computed next version, the rule that fired, the reason, the validations required and the publication order; the baseline is the LAST RELEASE (recorded revision or last git tag), never the parent of the target commit
- `bun tools/scripts/release/engine/prepare.script.ts` writes the computed versions into the manifests and the ledger mechanically, is idempotent and refuses to run when the plan has blockers
- `bun tools/scripts/release/engine/changelog.script.ts` renders the per-component changelog entries from the same plan (rule, reason, added/changed/removed symbols)
- `bun test tools/scripts/release/engine/tests/` passes and proves: a pure reformat is never an API change, a removed symbol is breaking, a new symbol is minor, an implementation-only change is patch, accumulated bumps take the maximum and never the sum, a pre-1.0 breaking change is published as the next minor, and the same inputs always produce the same plan
- `bun run validate` fails when a manifest version differs from the ledger, when a version is not plain semver, when a dependency is unknown or when a publishable component is missing from the ledger (negative proof: change a manifest version and the gate fails naming the component)
- package.json exposes `bun run release:plan` pointing at the engine plan command, and the validate gate audits that shortcut
- pr.yml gate job runs the Release Engine test suite and nightly.yml runs it in the Tier-1 matrix; all three workflows still parse and the CI workflow audit passes
