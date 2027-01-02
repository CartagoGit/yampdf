---
id: c-c3a1f090
title: "Prepare the first YamPdf alpha candidate from reviewed source"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T22:49:18.975Z
shipped-in:
  - "079e134c511a"
---

# c-c3a1f090 — Prepare the first YamPdf alpha candidate from reviewed source

## goal

Generate and validate the first alpha project and component release metadata from the last protected release and exact reviewed develop source.

## why

The release engine projects 0.33.0-alpha.1 from public 0.32.0 without plan blockers. The Linux x64 glibc rehearsal installed or built consumer artifacts for Rust, Composer, Go, NuGet and Maven. A protected candidate needs fresh exact-SHA certification and matching worker evidence before promotion or authorized npm OIDC publication.

## non-goals

- Advance the lifecycle policy or choose package versions manually while preparing a candidate.
- Publish npm from a local machine, publish to other registries, upload unapproved assets, or deploy.

## slices

- global_gate: none

### S1 — Stamp and verify the mechanical alpha candidate
- **Status**: done
- **DependsOn**: [f-07862b14 S1, x-d20f98b3 S1]
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/package/composer-root-compatibility.spec.ts`
- **Gate**: none
- **Decisions**: Recompute the alpha plan after all prerequisites land. Use the existing Release Engine and preserve protected publication receipts, lifecycle policy, and intentionally pinned worker adoptions. Candidate preparation leaves promotion to the exact-SHA verified release workflow.
- acceptance:
  - "Run `bun run release:plan --prerelease=alpha --json` from the exact integration source. Verify the last public version, planned component versions and empty blocker list."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --json`. Commit the generated proposal-scoped files using the canonical release preparation prefix. Run the command again and require an empty change list and clean git status."
  - "Run `bun test tools/scripts/release/engine/tests --bail`, `bun run validate` and the normal DelendAI delivery gate. Preserve GitHub certification for the exact resulting develop SHA before any promotion attempt."
- ledger: {"activeMs":236573,"agent":"gpt-6.2-sol","at":"2026-12-15T22:55:11.573Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c3a1f090-S1/prepare-the-first-yampdf-alpha-candidate-from","wallMs":236573}
- shipped-in: `079e134c511a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 079e134c511a, validate exit 0 and tests 199/199 claimed, no recorded run cited; acceptance 3/3: (1) Exact release plan on canonical source reports last public 0.32.0, next project 0.33.0-alpha.1, component alpha versions and blockers: []. (2) Ran prepare --prerelease=alpha twice; both returned changes=[] for 0.33.0-alpha.1 and the review worktree remained clean. (3) Exact release-engine suite passed 199/199 with 1184 expectations; validate passed. No promotion or registry publication was opened. — Authentic Luna review of canonical candidate 13dd010b3e274850e89c7ae4c8fef65cb6822370; review claim commit 079e134c511a. The corrected prerelease assertions accept canonical Cargo/Composer prerelease forms. Candidate remains pre-alpha rehearsal; GitHub workflow certification is separate and not inferred from local tests.

## acceptance

- Run `bun run release:plan --prerelease=alpha --json` from the exact integration source. Verify the last public version, planned component versions and empty blocker list.
- Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --json`. Commit the generated proposal-scoped files using the canonical release preparation prefix. Run the command again and require an empty change list and clean git status.
- Run `bun test tools/scripts/release/engine/tests --bail`, `bun run validate` and the normal DelendAI delivery gate. Preserve GitHub certification for the exact resulting develop SHA before any promotion attempt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T22:49:23.268Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c3a1f090-all/work"}
