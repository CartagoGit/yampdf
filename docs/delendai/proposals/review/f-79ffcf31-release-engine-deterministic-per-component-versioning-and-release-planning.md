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
last-transition-id: f24b0024-49d6-42ed-afac-ab1d8e0adbd4
last-correlation-id: f24b0024-49d6-42ed-afac-ab1d8e0adbd4
last-transition-from: in-progress
last-transition-at: 2026-12-04T01:52:02.042Z
shipped-in:
  - "d297932140e4bc843c0babf13a380879decf6612"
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
- **Status**: done
- **Files**: `new:releases/components.json`, `new:releases/policy.json`, `new:releases/state.json`, `new:docs/versioning.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "releases/components.json declares every component (core, ts, python, php, preview) with path, kind, registry, manifest, version field, tag prefix, dependencies and validations; releases/policy.json declares the ordered classification rules, the propagation rule and the validation rule; releases/state.json records the version every component carries, what was published to a registry and the last release"
  - "docs/versioning.md documents the model: independent SemVer lines per component, the fingerprints, the classification table, the propagation through the dependency graph, the commands and the owner's single approval step"
- shipped-in: `16f5021648b2`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at d297932140e4, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 2/2: (1) Inspected releases/components.json: 5 components (core, ts, python, php, preview), each with path, kind, registry, manifest, versionField, tagPrefix, dependenc… (2) Read docs/versioning.md: covers independent SemVer per component, 5 fingerprint types (implementation, public-API, contract, dependencies, package), classifica…

### S2 — Release Engine implementation (analyzers, fingerprints, planner, commands)
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/analyzer.model.ts`, `new:tools/scripts/release/engine/git.helper.ts`, `new:tools/scripts/release/engine/hash.helper.ts`, `new:tools/scripts/release/engine/registry.helper.ts`, `new:tools/scripts/release/engine/surface.analyzer.ts`, `new:tools/scripts/release/engine/fingerprint.service.ts`, `new:tools/scripts/release/engine/classify.service.ts`, `new:tools/scripts/release/engine/version.helper.ts`, `new:tools/scripts/release/engine/planner.service.ts`, `new:tools/scripts/release/engine/plan.script.ts`, `new:tools/scripts/release/engine/prepare.script.ts`, `new:tools/scripts/release/engine/changelog.script.ts`, `new:tools/scripts/release/engine/tests/engine.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/plan.script.ts` prints a deterministic plan per component: current version, computed next version, the rule that fired, the reason, the validations required and the publication order; the baseline is the LAST RELEASE (recorded revision or last git tag), never the parent of the target commit"
  - "`bun tools/scripts/release/engine/prepare.script.ts` writes the computed versions into the manifests and the ledger mechanically, is idempotent and refuses to run when the plan has blockers"
  - "`bun tools/scripts/release/engine/changelog.script.ts` renders the per-component changelog entries from the same plan (rule, reason, added/changed/removed symbols)"
  - "`bun test tools/scripts/release/engine/tests/` passes and proves: a pure reformat is never an API change, a removed symbol is breaking, a new symbol is minor, an implementation-only change is patch, accumulated bumps take the maximum and never the sum, a pre-1.0 breaking change is published as the next minor, and the same inputs always produce the same plan"
- shipped-in: `16f5021648b2`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at d297932140e4, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 4/4: (1) Ran bun run release:plan (exit 0). Output shows baseline 20c338748384 (recorded release state.json lastRelease) → target d074cb578f84. For each component: skip… (2) Ran bun tools/scripts/release/engine/prepare.script.ts --dry-run (exit 0, modified nothing). The script reads the plan, skips components with no release, and w… (3) Ran changelog.script.ts (exit 0). Output shows php 0.1.1 changelog entry with implementation-changed rule, reason (dependencies changed), no symbol additions/r… (4) bun test tools/scripts/release/engine/tests/ exit 0, 25 pass, 0 fail. Named test coverage: 'normalization: comments and whitespace never change a signature', '…

### S3 — Gate, owner shortcut and CI for the Release Engine
- **Status**: done
- **Files**: `tools/scripts/validate/validate.script.ts`, `package.json`, `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun run validate` fails when a manifest version differs from the ledger, when a version is not plain semver, when a dependency is unknown or when a publishable component is missing from the ledger (negative proof: change a manifest version and the gate fails naming the component)"
  - "package.json exposes `bun run release:plan` pointing at the engine plan command, and the validate gate audits that shortcut"
  - "pr.yml gate job runs the Release Engine test suite and nightly.yml runs it in the Tier-1 matrix; all three workflows still parse and the CI workflow audit passes"
- shipped-in: `16f5021648b2`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at d297932140e4, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 3/3: (1) bun run validate exit 0 at d297932. Negative proof confirmed in prior round: mutating bindings/php/composer.json version to '9.9.9' caused validate to exit non… (2) package.json scripts.release:plan = 'bun tools/scripts/release/engine/plan.script.ts'. bun run release:plan exit 0 confirmed. validate.script.ts contains a che… (3) bun run validate (which includes the CI workflow audit) exit 0. Inspected .github/workflows/pr.yml: gate job runs bun test tools/scripts/release/engine/tests/.…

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
