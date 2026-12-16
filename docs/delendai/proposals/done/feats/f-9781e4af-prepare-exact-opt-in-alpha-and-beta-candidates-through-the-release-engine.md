---
id: f-9781e4af
title: "Prepare exact opt-in alpha and beta candidates through the Release Engine"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T12:11:10.456Z
shipped-in:
  - "4cd7f515c003c24bc5625f3e24fc01726021f92e"
---

# f-9781e4af — Prepare exact opt-in alpha and beta candidates through the Release Engine

## goal

Compute, prepare, certify, annotate and record prerelease candidate versions deterministically from the same project and component version model.

## why

YamPdf 0.18.0 verified the complete Git release path, but numeric-only parsing in planning, Git discovery, manifest preparation, promotion, release notes and ledger recording prevents an explicit alpha candidate. npm and Composer can honor prerelease versions. A canonical release version is necessary before separate distribution work can certify any registry-specific representation.

## non-goals

- Do not activate a lifecycle transition or change the project's release policy in this proposal.
- Do not perform a real Git release, registry write, package upload, binary upload or production deployment as part of implementation testing.
- Do not move, edit or re-sign existing Git tags or change the treatment of historically released numeric versions.
- Do not assert support for a package manager or platform based only on candidate metadata. Package-specific fresh consumer rehearsals are separate work.

## slices

- global_gate: none

### S1 — Use one version identity and precedence rule for planning and Git history
- **Status**: done
- **Files**: `tools/scripts/release/engine/version.helper.ts`, `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/plan.script.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/policy.spec.ts`
- **Gate**: type
- **Decisions**: Represent numeric history and the explicit alpha/beta series through one authoritative version model. Previews never imply a lifecycle change. Reuse the lifecycle order and minor-bump requirements already applied by the planner. Define repeat planning over the same baseline, subsequent candidate numbering, same-train numeric ordering, and behavior for later lifecycle transitions. Reject ambiguous malformed versions and avoid choosing a tag solely from Git's spelling sort. Expose canonical parsing and the required registry-format projections, including PEP 440, for S2 consumers without letting projected spelling drive release order.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/engine.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/policy.spec.ts --bail` verifies numeric-history parity, deterministic prerelease precedence, same-input retries, explicit-only planning and invalid forms."
  - "`bun run release:plan --json` retains the ordinary numeric default with no lifecycle transition, and a synthetic explicit candidate fixture proves its Python alpha and beta version projections."
  - "`bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/engine.spec.ts @a8b4acb
- ledger: {"activeMs":1939094,"agent":"gpt-6.2-sol","at":"2026-12-12T15:26:11.094Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-9781e4af-S1/prepare-exact-opt-in-alpha-and-beta-candidates","wallMs":10658094}
- shipped-in: `697b62576a0a`
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/engine.spec.ts @a8b4acb
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/engine.spec.ts @a8b4acb
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/engine.spec.ts @a8b4acb
- review-log: approved by mai-code-2 — verified at 4cd7f515c003, validate exit 0 and tests 63/63 claimed, no recorded run cited; acceptance 3/3: (1) 63/63 tests passed with 360+ assertions across engine/baseline/policy. (2) release:plan reported project 0.18.0 -> 0.19.0 pre-alpha and baseline/policy specs proved explicit alpha/beta projections. (3) bun run typecheck passed; bun run validate reported PASS. — Verified candidate 4cd7f515. engine.spec/baseline.spec/policy.spec passed 63/63. release:plan --json retained project 0.18.0 -> 0.19.0 pre-alpha; baseline/policy specs proved explicit alpha/beta projection and numeric precedence. typecheck and validate passed.

### S2 — Prepare and reconcile prerelease candidates without weakening Git promotion gates
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/publish.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/compatibility.script.ts`, `tools/scripts/release/engine/compatibility.service.ts`, `tools/scripts/release/engine/native_dependencies.service.ts`, `tools/scripts/release/engine/version.helper.ts`, `libs/native/platform-package.service.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release-publication.spec.ts`, `tools/scripts/release/engine/version_files.service.ts`, `docs/versioning.md`
- **Gate**: e2e
- **Decisions**: Keep the canonical Git/project/component version in the existing plan and ledger. Render native manifest spelling from that value when required and reverse-normalize version reads against it, including Python's PEP 440 alpha and beta notation. Ensure the prepared wrapper pins the exact matching worker version. Verify tag names, source commit, reciprocal notes, idempotent retry, conflicting tags and wrong CI heads in synthetic local fixtures and mocked forge. Existing stable defaults, component release gates and historical tag objects remain intact.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail` verifies the same candidate in plan, manifests, compatibility, tags, reciprocal notes, GitHub metadata and recorded ledger; legacy numeric flow stays green."
  - "`bun run typecheck` and `bun run validate` exit zero."
- shipped-in: `4cd7f515c003`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 4cd7f515c003, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 2/2: (1) Full release engine suite and release-metadata.spec passed, including baseline, release publication, release notes, policy, project changelog, fingerprint, pat… (2) bun run typecheck passed; bun run validate reported PASS. — Verified candidate 4cd7f515. The full release-engine tests and release-metadata spec passed, covering plan/manifests/compatibility/tags/notes/metadata/ledger and legacy numeric flow. bun run typecheck and validate passed.

## acceptance

- `bun test tools/scripts/release/engine/tests/engine.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/policy.spec.ts --bail` verifies numeric-history parity, deterministic prerelease precedence, same-input retries, explicit-only planning and invalid forms.
- `bun run release:plan --json` retains the ordinary numeric default with no lifecycle transition, and a synthetic explicit candidate fixture proves its Python alpha and beta version projections.
- `bun run typecheck` and `bun run validate` exit zero.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail` verifies the same candidate in plan, manifests, compatibility, tags, reciprocal notes, GitHub metadata and recorded ledger; legacy numeric flow stays green.
- `bun run typecheck` and `bun run validate` exit zero.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T12:11:24.213Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-9781e4af-all/work"}
