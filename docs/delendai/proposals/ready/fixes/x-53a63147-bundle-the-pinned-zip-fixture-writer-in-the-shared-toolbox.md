---
id: x-53a63147
title: "Bundle the pinned ZIP fixture writer in the shared toolbox"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:41:24.624Z
---

# x-53a63147 — Bundle the pinned ZIP fixture writer in the shared toolbox

## goal

Run release evidence archive fixtures inside the single project toolbox without borrowing the host ZIP binary.

## why

The canonical toolbox includes unzip but not zip. Four alpha documentation fixture cases fail in the Bun 1.4.3 image, and npm, NuGet and Preview proof tests also create ZIP fixtures. The existing pinned archive tooling should cover fixture creation as well as reading.

## non-goals

- No host package installation, production deployment, release policy change, or permanent additional image.

## slices

- global_gate: none

### S1 — Install the pinned ZIP fixture writer in the shared toolbox
- **Status**: pending
- **Files**: `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`
- **Gate**: type
- **Decisions**: Install the security-updated Debian Bookworm package at the end of the common toolbox stage to preserve the heavy toolchain cache and cover both default and Ruby targets.
- acceptance:
  - "Build using `bun run toolbox build` under a temporary local tag; confirm pinned zip and unzip are available without mounting host executables."
  - "Run `bun test tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` in the built toolbox with the network disabled; verify archive fixtures and docs checks pass."
  - "Run `bun run validate` and remove the temporary tag after verification."

## acceptance

- Build using `bun run toolbox build` under a temporary local tag; confirm pinned zip and unzip are available without mounting host executables.
- Run `bun test tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` in the built toolbox with the network disabled; verify archive fixtures and docs checks pass.
- Run `bun run validate` and remove the temporary tag after verification.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:41:32.693Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-53a63147-all/toolbox-zip-fixtures"}
