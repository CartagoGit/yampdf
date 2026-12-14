---
id: r-949e1940
title: "Name the runner and external MCP application folders by purpose"
kind: refactor
status: review
type: proposal
track: architecture
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:22:34.509Z
---

# r-949e1940 — Name the runner and external MCP application folders by purpose

## goal

Move the local runner to apps/runner and the agent-facing MCP app to apps/external-mcp, then align active tooling, architecture and versioning references.

## why

The old apps/yampdf path does not tell contributors the app runs local scripts. The old apps/yampdf-mcp repeats the repository name and obscures that this is the external agent integration. Workspace, package, CI and release paths currently encode both directories.

## non-goals

- Rename public CLI commands, the MCP wire identity, workspace package names, component IDs or existing Git tags.
- Restructure directories whose names already identify their purpose or change application behavior.

## slices

- global_gate: none

### S1 — Move both app directories and reconcile all active references
- **Status**: review
- **Files**: `del:apps/yampdf-mcp/README.md`, `new:apps/external-mcp/README.md`, `del:apps/yampdf-mcp/package.json`, `new:apps/external-mcp/package.json`, `del:apps/yampdf-mcp/src/catalog.service.ts`, `new:apps/external-mcp/src/catalog.service.ts`, `del:apps/yampdf-mcp/src/server.script.ts`, `new:apps/external-mcp/src/server.script.ts`, `del:apps/yampdf-mcp/tests/archive-smoke.helper.ts`, `new:apps/external-mcp/tests/archive-smoke.helper.ts`, `del:apps/yampdf-mcp/tests/mcp.spec.ts`, `new:apps/external-mcp/tests/mcp.spec.ts`, `del:apps/yampdf/CHANGELOG.md`, `new:apps/runner/CHANGELOG.md`, `del:apps/yampdf/package.json`, `new:apps/runner/package.json`, `del:apps/yampdf/src/host.service.ts`, `new:apps/runner/src/host.service.ts`, `del:apps/yampdf/src/yampdf.script.ts`, `new:apps/runner/src/yampdf.script.ts`, `del:apps/yampdf/tests/host.spec.ts`, `new:apps/runner/tests/host.spec.ts`, `.github/workflows/pr.yml`, `CHANGELOG.md`, `README.md`, `bun.lock`, `docs/planning/02-architecture.md`, `docs/versioning.md`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `package.json`, `releases/compatibility.json`, `releases/components.json`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/package/mcp-smoke.script.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tests/path-migration.spec.ts`
- **Gate**: type
- **Decisions**: Keep the two moves in one atomic slice because they share lockfile and CI paths. Regenerate Bun workspace and release compatibility metadata in place. Maintain historical release fingerprints through existing path migration normalization. Keep the command runner, MCP stdio contract and packaged artifact entrypoints compatible. Update the architecture map to include the active applications and shared libraries. Preserve recorded evidence at old Git revisions.
- acceptance:
  - "`bun install --frozen-lockfile` and `bun run validate` pass with only the new active workspace paths."
  - "`bun test apps/runner/tests apps/external-mcp/tests libs/package-downloads/tests --timeout 60000 --bail` proves both existing application entrypoints and the downloads command still work."
  - "`bun test tools/scripts/release/engine/tests/path-migration.spec.ts tools/scripts/ci/certification.spec.ts --bail` verifies unchanged identities for a pure runner move and routing of the renamed app paths to their original CI surfaces."
- shipped-in: `5e24b2817de3`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/path-migration.spec.ts @106769c

### S2 — Recognize generated dependency residue after app moves
- **Status**: done
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: Ignore a directory with no manifest only when its sole entry is a generated node_modules directory or link. Continue to require every directory containing application material to declare its workspace manifest.
- acceptance:
  - "`bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest."
- review-state: delegated
- follow-up: r-e0edeff8

## acceptance

- `bun install --frozen-lockfile` and `bun run validate` pass with only the new active workspace paths.
- `bun test apps/runner/tests apps/external-mcp/tests libs/package-downloads/tests --timeout 60000 --bail` proves both existing application entrypoints and the downloads command still work.
- `bun test tools/scripts/release/engine/tests/path-migration.spec.ts tools/scripts/ci/certification.spec.ts --bail` verifies unchanged identities for a pure runner move and routing of the renamed app paths to their original CI surfaces.
- `bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":673626,"agent":"gpt-6-luna","at":"2026-12-14T20:22:39.196Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/r-949e1940-all-G2/descriptive-app-directories","wallMs":673626}
