---
id: f-c2aa140c
title: "Document and stage registry packages from a single operator workflow"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T14:40:07.728Z
shipped-in:
  - "24e6ad218251"
  - "e1e08c7e7beac567e7b3cd6019b57f0109c8fe68"
---

# f-c2aa140c — Document and stage registry packages from a single operator workflow

## goal

Make the per-registry configuration and the exact offline staging route operable from GitHub Actions and the terminal.

## why

The owner is preparing registry access. Existing release tooling is Git-only and current registry-candidate Actions can build and verify artifacts, but lack a sourced operator runbook for every destination, a package.json dispatch command and a separately authorized publisher. GitHub Releases and package registries have distinct provenance and permission boundaries.

## non-goals

- Use real registry credentials or perform a production publication in this proposal
- Add published archives or secrets to Git history
- Make registry pushes or release-asset uploads part of the ordinary Git tag command

## slices

- global_gate: none

### S1 — Provide an exact setup guide and terminal staging command
- **Status**: done
- **Files**: `docs/distribution.md`, `package.json`, `new:tools/scripts/package/distribution-operator.script.ts`, `new:tools/scripts/package/distribution-operator.spec.ts`
- **Gate**: type
- **Decisions**: Document verified click paths for npm and its worker packages, PyPI, Packagist, Maven Central, crates.io, Go and NuGet, GitHub environments, planned vs existing workflows and shellEnvs placeholders. Cover access, first use, ongoing publishing, authentication method, safe account details to share, exact archive checks and a no-upload terminal preparation route. Read real component IDs, tag prefixes and formats from existing release catalogs. A plan writes nothing to the forge; an explicit terminal dispatch invokes the existing read-only registry-candidate workflow with its actual inputs.
- acceptance:
  - "`bun test tools/scripts/package/distribution-operator.spec.ts --bail` verifies plan-only default, valid staging parameters, unsupported component and version rejection, and no credentials or write workflow in the staging route."
  - "`bun run distribution -- --help`, `bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @24e6ad2
- ledger: {"activeMs":16870,"agent":"gpt-6-luna","at":"2026-12-14T00:32:39.870Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-c2aa140c-S1-G2/registry-operator","wallMs":1094870}
- shipped-in: `24e6ad218251`
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @24e6ad2
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @24e6ad2
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @24e6ad2
- review-log: approved by mai-code-2-flash — verified at 24e6ad218251, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g30): 3 pass, 0 fail, 10 expect() calls, exit 0. The three green rows map to every b… (2) All three ran exactly as declared: bun run distribution -- --help exit 0 printing "Usage: bun run distribution -- COMPONENT VERSION MERGED_PR [--stage]" with t… — All gates executed in the review worktree at the tree containing the S1 delivery 24e6ad218251 (ancestor of HEAD; remaining listed commits are the create-unit merge and transition chore). Gate type green. Non-goals hold: distribution.md documents setup without embedding credentials; the operator stays plan/read-only-dispatch, no publish path added.

### S2 — Stage a static Composer package repository from certified PHP releases
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `docs/distribution.md`, `new:tools/scripts/package/composer-feed.script.ts`, `new:tools/scripts/package/composer-feed.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing PHP registry candidate ZIP and verified receipt as the source for Composer packages.json. Stage a self-contained static feed suitable for the existing GitHub Pages site, with a versioned ZIP per exact candidate. Keep one public source repository and one package for PHP, Symfony and Laravel. Stage locally without a registry write or Pages deployment.
- acceptance:
  - "`bun test tools/scripts/package/composer-feed.spec.ts --bail` proves version indexing, archive integrity and conflict rejection."
  - "`bun run validate` passes; a clean Composer install from the staged repository runs native PDF inspection and merge."
- criterion-evidence: 1 pass tools/scripts/package/composer-feed.spec.ts @97d94ba
- ledger: {"activeMs":159741,"agent":"gpt-6-luna","at":"2026-12-14T00:09:49.741Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-c2aa140c-S2/composer-in-yampdf","wallMs":159741}
- shipped-in: `fccb624eb391`
- criterion-evidence: 1 pass tools/scripts/package/composer-feed.spec.ts @97d94ba
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/package/composer-feed.spec.ts @97d94ba
- criterion-evidence: 1 pass tools/scripts/package/composer-feed.spec.ts @97d94ba
- review-log: approved by mai-code-2-flash — verified at e1e08c7e7bea, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree: 2 pass, 0 fail, 7 expect() calls, exit 0 — "indexes all verified component versions with exact archived bytes a… (2) validate: exit 0 with verdict "validate: PASS" (ran twice in this worktree, both green). The clean-install proof ran end to end, fully offline (--network none … — All gates executed in the review worktree at the tree containing the S2 delivery e1e08c7e7beac567e7b3cd6019b57f0109c8fe68 (ancestor of HEAD). The provenance.json fed to the staging carries the candidate's true local identity (component/version/commit/tag php/v0.10.2) cross-checked against the prepared receipt; the gh-verified promotion fields belong to the CI registry-candidate workflow (network+auth) and are outside this offline gate — the staging itself verified receipt identity, sizes and sha256 locally. Gate type green (validate + the S1 typecheck also covers this slice's files). Non-goals hold: no credentials in the feed, no publish path — staging writes a local directory only.

## acceptance

- `bun test tools/scripts/package/distribution-operator.spec.ts --bail` verifies plan-only default, valid staging parameters, unsupported component and version rejection, and no credentials or write workflow in the staging route.
- `bun run distribution -- --help`, `bun run typecheck` and `bun run validate` exit 0.
- `bun test tools/scripts/package/composer-feed.spec.ts --bail` proves version indexing, archive integrity and conflict rejection.
- `bun run validate` passes; a clean Composer install from the staged repository runs native PDF inspection and merge.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T14:40:13.155Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-c2aa140c-all/work"}
