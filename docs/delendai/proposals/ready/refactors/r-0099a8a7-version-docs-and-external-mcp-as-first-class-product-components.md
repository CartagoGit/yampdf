---
id: r-0099a8a7
title: "Version Docs and external MCP as first-class product components"
kind: refactor
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T08:41:20.678Z
---

# r-0099a8a7 — Version Docs and external MCP as first-class product components

## goal

Extend mechanical component versioning and changelog/tag/release generation to every current runnable YamPdf application, with coherent internal package names and exact release-matrix evidence.

## why

The current canonical releases/components.json versions Preview, runner, Benchmarks and Downloads independently, but omits apps/docs and apps/external-mcp despite their separate manifests, runnable source and tests. The external MCP source was just extended with verified SDK examples, yet its own version and changelog cannot be derived from the registry. The Docs shell similarly has no independently linked component release. The owner previously requested all product sections versioned mechanically and meaningful directory/package names. Existing internal names @yampdf/mcp and @yampdf/local-runner also differ from their actual app ownership directories external-mcp and runner. Align them while preserving public CLI and packaged SDK names.

## non-goals

- Do not publish Docs or MCP to a registry, deploy Pages, change public npm package names or create additional repositories.
- Do not edit versions by hand, rewrite historical annotated tags/releases/receipts or invent registry download data for private apps.

## slices

- global_gate: none

### S1 — Register every application and mechanically onboard component changelogs
- **Status**: pending
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `apps/docs/src/data/distribution-ledger.service.ts`, `tools/scripts/release/engine/fingerprint.service.ts`, `apps/docs/src/data/app-versions.service.ts`, `apps/docs/tests/app-versions.spec.ts`, `apps/external-mcp/src/server.script.ts`, `apps/external-mcp/tests/mcp.spec.ts`, `releases/components.json`, `releases/state.json`, `releases/compatibility.json`, `apps/external-mcp/package.json`, `apps/runner/package.json`, `bun.lock`, `new:apps/docs/CHANGELOG.md`, `new:apps/external-mcp/CHANGELOG.md`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `docs/planning/support-matrix.json`
- **Gate**: type
- **Decisions**: Use existing Release Engine support for new source-only application components to compute initial versions (no hand-written release numbers). Add docs and external-mcp registry entries with actual production dependencies and validations (docs-suite/mcp-suite), tag prefixes and no publishable registry. Audit existing support data and docs matrix consumers for new components without misleading package download rows. Keep canonical shared source dependency paths per actual app imports. Align private workspace names @yampdf/docs, @yampdf/external-mcp, @yampdf/runner and frozen lockfile without altering runtime entrypoints. Prove historical tagged worktrees still plan and verify release metadata using the registry at their tag; add exact current missing-app regression so future runnable apps get mechanically represented. Use current Git-only application conventions. Include the Docs application source in production fingerprints while still ignoring repository documentation. Report Docs and external MCP versions in their own build manifest and server handshake. Keep the existing project identity and historical build fallbacks.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json`; prove mechanically chosen initial docs/MCP versions, expected component dependents, historical receipts preserved, no extra registry publication, actual private workspace names and correct validation surface."
  - "Run `bun test tools/scripts/release/engine/tests --bail`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`, and the actual docs/MCP focused suites. Verify generated compatibility and reciprocal release notes include all registered apps and no fake npm/PHP registry entries. New tags only in a later independently certified protected release."

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json`; prove mechanically chosen initial docs/MCP versions, expected component dependents, historical receipts preserved, no extra registry publication, actual private workspace names and correct validation surface.
- Run `bun test tools/scripts/release/engine/tests --bail`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`, and the actual docs/MCP focused suites. Verify generated compatibility and reciprocal release notes include all registered apps and no fake npm/PHP registry entries. New tags only in a later independently certified protected release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T08:41:26.211Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/r-0099a8a7-all/work"}
