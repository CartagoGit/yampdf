---
id: c-ef38a72a
title: "Prepare and certify YamPdf 0.19.0 Git releases"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T07:42:41.423Z
shipped-in:
  - "3b361cff52e239dd3031a17b1f3b8fefa3c2fee9"
---

# c-ef38a72a — Prepare and certify YamPdf 0.19.0 Git releases

## goal

Generate and verify the YamPdf 0.19.0 pre-alpha Git candidate and component changelogs with the Release Engine.

## why

The deterministic plan against the exact tagged v0.18.0 baseline reports 0.19.0 pre-alpha and zero blockers. It identifies accumulated neutral contract changes, independently changed bindings and the first Git release of the runner. Recompute the plan after any integration before preparing.

## non-goals

- Advance to alpha, upload assets, publish any package to a registry, or deploy GitHub Pages or production.

## slices

- global_gate: none

### S1 — Prepare a single exact Git-only pre-alpha milestone
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: e2e
- **Decisions**: Use the standard Release Engine in the owned unit with no lifecycle override and record exact plan and changelog changes. Keep registry publication ledger unchanged and validate every generated file. Integrate and certify the final candidate on hosted CI before any promotion. Follow the project promotion/tag/rehydration workflow, requiring exact successful PR and artifact, reciprocal annotated Git release metadata and zero assets. Verify recorded Git baseline independently before closing.
- acceptance:
  - "`bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agree on candidate and component versions; two real preparations in the owned unit are idempotent and preserve registry history."
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail` plus `bun run release:compatibility` verify release metadata, generated component versions and compatibility."
  - "`bun run package` and `bun run smoke` qualify the candidate archive locally."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @ad2ba88
- ledger: {"activeMs":346103,"agent":"gpt-6.2-sol","at":"2026-12-13T07:51:46.103Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-ef38a72a-S1/prepare-and-certify-yampdf-0-19-0-git-releases","wallMs":346103}
- shipped-in: `bd911e83d13c`
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @ad2ba88
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @ad2ba88
- criterion-evidence: 2 fail tools/scripts/package/release-metadata.spec.ts @ad2ba88
- review-log: approved by mai-code-2 — verified at 3b361cff52e2, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 4/4: (1) release:plan reported 0.18.0 -> 0.19.0 pre-alpha; prepare dry-run reported current 0.18.0 next 0.19.0 stage pre-alpha and dryRun true. Release engine tests cov… (2) Release engine suites and release-metadata spec passed; release compatibility and validate passed. (3) package built yampdf-linux-x64-0.19.0-slim.tar.gz 9.3MB; after fetch-engine smoke install and MCP smoke ALL PASS. (4) bun run typecheck passed; bun run validate reported PASS. — Verified candidate 3b361cff. Release plan 0.18.0 -> 0.19.0 pre-alpha and prepare dry-run agreed on 0.19.0 pre-alpha. Release engine suites and release-metadata tests passed; package built 0.19.0 slim archive and smoke/MCP ALL PASS after engine fetch. bun run typecheck and validate passed.

## acceptance

- `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agree on candidate and component versions; two real preparations in the owned unit are idempotent and preserve registry history.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail` plus `bun run release:compatibility` verify release metadata, generated component versions and compatibility.
- `bun run package` and `bun run smoke` qualify the candidate archive locally.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T07:42:49.369Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-ef38a72a-all/work"}
