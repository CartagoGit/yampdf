---
id: c-257c5d4a
title: "Refresh and maintain the pinned toolbox dependencies"
kind: chore
status: ready
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:08:39.383Z
---

# c-257c5d4a — Refresh and maintain the pinned toolbox dependencies

## goal

Keep the single YamPdf toolbox tied to reviewable, current dependency releases and add its Debian image to regular Dependabot maintenance.

## why

Dependabot currently ignores the only Dockerfile and the Debian base reference is mutable. Node.js 22.13.0 and pypdf 5.1.0 predate upstream defensive updates for their supported lines.

## non-goals

- Keep the Debian bookworm compatibility target, one Dockerfile and one build path. Preserve the supported minimum versions for SDK consumers. No registry or deployment changes.

## slices

- global_gate: none

### S1 — Build the toolbox with pinned base and security-maintained runtimes
- **Status**: pending
- **Files**: `.github/dependabot.yml`, `docker/toolbox/Dockerfile`, `docker/toolbox/README.md`, `tools/scripts/toolbox/toolbox.script.ts`
- **Gate**: e2e
- **Decisions**: Pin the exact locally verified official Debian image index used by the current toolbox. Set a weekly Docker updater on docker/toolbox, with one open maintenance PR. Keep normal tests and dependency gates in charge of accepting future digests. Use Node 22.24.0 on the current toolbox Node major and pypdf 7.3.1 on its compatible Python 3.11 interpreter. Verify exact upstream binary and wheel hashes. Keep documentation linked to the operational pins and check the deterministic PDF oracle on representative valid fixtures.
- acceptance:
  - "`docker manifest inspect --verbose` verifies the declared Debian digest has the expected Linux amd64 platform, and `docker image inspect` resolves the same local platform image ID before and after the pin."
  - "`bun run validate` passes and the Dependabot YAML parses with exactly one Docker ecosystem entry scoped to `/docker/toolbox`."
  - "`bun run toolbox build` verifies both artifact checksums and a local instance reports the pinned Node and pypdf versions."
  - "`bun run test:fixtures` and `bun run validate` pass and a representative worker-backed archive or runtime smoke works through the updated toolbox."
  - "`YAMPDF_TOOLBOX_IMAGE=yampdf-toolbox:security-verify-c257c5d4a bun run toolbox build` uses the ordinary build path and exact pinned Sass/Jackson metadata. The combined build image ID must match the one used for the offline compose, Java and projection checks without changing the existing local default toolbox tag."

## acceptance

- `docker manifest inspect --verbose` verifies the declared Debian digest has the expected Linux amd64 platform, and `docker image inspect` resolves the same local platform image ID before and after the pin.
- `bun run validate` passes and the Dependabot YAML parses with exactly one Docker ecosystem entry scoped to `/docker/toolbox`.
- `bun run toolbox build` verifies both artifact checksums and a local instance reports the pinned Node and pypdf versions.
- `bun run test:fixtures` and `bun run validate` pass and a representative worker-backed archive or runtime smoke works through the updated toolbox.
- `YAMPDF_TOOLBOX_IMAGE=yampdf-toolbox:security-verify-c257c5d4a bun run toolbox build` uses the ordinary build path and exact pinned Sass/Jackson metadata. The combined build image ID must match the one used for the offline compose, Java and projection checks without changing the existing local default toolbox tag.
